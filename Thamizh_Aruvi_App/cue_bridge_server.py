#!/usr/bin/env python3
"""
Cue bridge server -- the backend for backdrop_cue_controller.html.

No live mic/mixer input -- uses the same offline analysis and playback
as final_show.py (librosa tempo/beat/band/centroid analysis of the real
track, sounddevice playback). Every sequence, including the audio-driven
ones (Multiband, All-Pulse, Dynamics, Centroid Sweep, Vocal Spotlight),
is driven by REAL numbers from the actual track at the current real
playback position -- not a fake idle wave.

The web UI's trigger_portion buttons let the operator manually choose
WHICH sequence is active at any moment (overriding any fixed timeline),
while the underlying audio numbers stay real throughout.

SETUP:
    pip install numpy pillow matplotlib librosa sounddevice imageio-ffmpeg websockets

RUN:
    python cue_bridge_server.py --file "your_track.mp3" --photo stage_photo.png

Then open backdrop_cue_controller.html in a browser, click Connect
(default ws://localhost:8765), and use the Live/Showtime tab.
"""

import argparse
import asyncio
import json
import os
import socket
import sys
import threading
import time

import numpy as np
from PIL import Image, ImageFilter

import matplotlib
for _b in ["TkAgg", "QtAgg", "Qt5Agg", "GTK3Agg"]:
    try:
        if _b == "TkAgg":
            import tkinter
        elif _b == "QtAgg":
            import PyQt6
        elif _b == "Qt5Agg":
            import PyQt5
        matplotlib.use(_b)
        break
    except Exception:
        continue
import matplotlib.pyplot as plt
import matplotlib.animation as animation

import websockets

# ---------------------------------------------------------------
# Panel geometry (calibrated against stage_photo.png specifically)
# ---------------------------------------------------------------
PANELS = {
    "L_front": (60, 295, 177, 510),
    "L_mid":   (228, 205, 316, 300),
    "L_back":  (124, 122, 226, 310),
    "R_front": (693, 164, 787, 338),
    "R_mid":   (763, 256, 868, 449),
    "R_back":  (873, 154, 1015, 495),
}
# Confirmed depth pairing (per the numbered reference photo):
#   closest = 1 & 6, middle = 2 & 5, farthest = 3 & 7 (their numbering)
PAIRS = {
    "front": ("L_front", "R_mid"),
    "mid":   ("L_back", "R_front"),
    "back":  ("L_mid", "R_back"),
}
LEFT_PANELS = ["L_front", "L_mid", "L_back"]
RIGHT_PANELS = ["R_front", "R_mid", "R_back"]
CHASE_ORDER = ["L_back", "L_mid", "L_front", "R_front", "R_mid", "R_back"]
CENTER_BOX = (337, 252, 682, 424)  # calligraphy panel -- glow only, artwork itself untouched

FLOOR = 0.30

# ---------------------------------------------------------------
# UDP output to the ESP32(s) -- transmits the same 6 brightness values
# already used to draw the preview window, as one byte (0-255) per panel.
#
# This fixed order is the CONTRACT between this script and whatever is
# listening on the other end. It does NOT need to know or care whether
# that's today's bench-test plain LEDs, the final WS2812B panels, or a
# master/slave pair -- only the receiving sketch's own pin/panel mapping
# needs to match this same order.
PANEL_ORDER = ["L_front", "L_mid", "L_back", "R_front", "R_mid", "R_back"]  # = stage panels 1,2,3,5,6,7

_udp_sock = None
_udp_target = None  # (ip, port) or None if disabled
_udp_thread_started = False
_udp_stop_event = threading.Event()

# ---------------------------------------------------------------
# Stream mode -- live mic/line-in amplitude capture, speaker pass-
# through, and direct UDP output. Mutually exclusive with normal mode.
# ---------------------------------------------------------------
_server_mode = "normal"          # "normal" or "stream"
_stream_amplitude = 0.0          # latest RMS amplitude (0.0 - 1.0), written by capture thread
_stream_capture_stream = None    # sounddevice InputStream
_stream_output_stream = None     # sounddevice OutputStream (speaker pass-through)
_stream_stop_event = threading.Event()
STREAM_BLOCK_SIZE = 512          # capture chunk (~23ms @ 22050Hz, ~11ms @ 44100Hz)
STREAM_SMOOTHING = 0.3           # exponential smoothing (0 = instant, 1 = frozen)
_stream_peak = 0.001             # adaptive peak tracker for normalization


def init_udp_output(ip, port):
    global _udp_sock, _udp_target
    if not ip:
        print("[udp] no --esp32-ip given -- UDP output to hardware is disabled, preview-only.")
        return
    _udp_sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    _udp_target = (ip, port)
    print(f"[udp] sending brightness frames to {ip}:{port}")
    start_udp_thread()


def send_udp_frame(brightness, blackout, center_brightness=FLOOR):
    """Send one 6-byte brightness packet immediately over UDP."""
    if _udp_sock is None or _udp_target is None:
        return
    payload = bytearray(6)
    for idx, name in enumerate(PANEL_ORDER):
        v = 0.0 if blackout else brightness.get(name, FLOOR)
        payload[idx] = max(0, min(255, int(round(v * 255))))
    try:
        _udp_sock.sendto(bytes(payload), _udp_target)
    except OSError as e:
        print(f"[udp send error] {e}")


def _udp_worker():
    """Dedicated background loop for UDP output -- completely decoupled from Matplotlib.
    Runs at a rock-steady ~40Hz (25ms interval) directly reading playback_time.
    In stream mode, yields to the stream worker instead."""
    while not _udp_stop_event.is_set():
        # Stream mode has its own amplitude-driven UDP path
        if _server_mode == "stream":
            amp = _stream_amplitude
            brightness = {name: FLOOR + (1 - FLOOR) * amp for name in PANELS}
            send_udp_frame(brightness, blackout=False, center_brightness=FLOOR + (1 - FLOOR) * amp * 0.5)
            time.sleep(0.025)
            continue

        data = TRACK_LIBRARY.get(ACTIVE["name"])
        if data is None:
            send_udp_frame({}, blackout=False)
            time.sleep(0.04)
            continue

        if _playback_paused.is_set():
            # Frozen while paused
            time.sleep(0.025)
            continue

        t = min(playback_time["t"], data["duration"] - 0.01)
        i = frame_index(t, data)
        local_t = time.monotonic() - CURRENT["switch_t"]
        brightness, blackout, center_b = CURRENT["fn"](i, data, local_t)
        send_udp_frame(brightness, blackout, center_b)
        time.sleep(0.025)


def start_udp_thread():
    global _udp_thread_started
    if not _udp_thread_started and _udp_target is not None:
        _udp_thread_started = True
        threading.Thread(target=_udp_worker, daemon=True, name="UDP-StageOutput").start()
        print("[udp] dedicated high-rate output thread active (~40Hz)")


# ---------------------------------------------------------------
# Stream mode engine -- mic/line-in capture, amplitude extraction,
# and speaker pass-through so the audience hears the mixer output.
# ---------------------------------------------------------------
def _find_input_device():
    """Find the best mic/line-in input device for stream mode.
    Returns (device_index, device_info) or (None, None) if nothing found."""
    import sounddevice as sd
    devices = sd.query_devices()
    # Prefer explicitly named line-in / mixer inputs
    for idx, dev in enumerate(devices):
        if dev['max_input_channels'] < 1:
            continue
        name_lower = dev['name'].lower()
        # Prefer line-in or mixer inputs
        if any(kw in name_lower for kw in ['line', 'mixer', 'input']):
            print(f"[stream] selected input device [{idx}]: {dev['name']} "
                  f"({dev['max_input_channels']}ch, {dev['default_samplerate']}Hz)")
            return idx, dev
    # Fall back to default input
    try:
        default_idx = sd.default.device[0]
        if default_idx is not None and default_idx >= 0:
            dev = devices[default_idx]
            if dev['max_input_channels'] >= 1:
                print(f"[stream] using default input device [{default_idx}]: {dev['name']} "
                      f"({dev['max_input_channels']}ch, {dev['default_samplerate']}Hz)")
                return default_idx, dev
    except Exception:
        pass
    # Last resort: first device with input channels
    for idx, dev in enumerate(devices):
        if dev['max_input_channels'] >= 1:
            print(f"[stream] fallback input device [{idx}]: {dev['name']}")
            return idx, dev
    return None, None


def _start_stream_capture():
    """Opens mic/line-in capture stream and speaker pass-through.
    Audio from the mixer flows through the PC to speakers AND gets
    amplitude-analyzed for UDP output -- ultra-low-latency path."""
    global _stream_capture_stream, _stream_output_stream, _stream_amplitude, _stream_peak
    import sounddevice as sd

    _stream_stop_event.clear()
    _stream_amplitude = 0.0
    _stream_peak = 0.001

    dev_idx, dev_info = _find_input_device()
    if dev_idx is None:
        print("[stream ERROR] no input device found -- stream mode unavailable")
        return False

    sr = int(dev_info['default_samplerate'])
    channels = min(dev_info['max_input_channels'], 2)  # mono or stereo

    # Speaker pass-through output stream
    try:
        _stream_output_stream = sd.OutputStream(
            samplerate=sr,
            channels=channels,
            dtype='float32',
            blocksize=STREAM_BLOCK_SIZE,
            latency='low',
        )
        _stream_output_stream.start()
        print(f"[stream] speaker pass-through active ({sr}Hz, {channels}ch)")
    except Exception as e:
        print(f"[stream] speaker pass-through failed: {e} -- capture-only mode")
        _stream_output_stream = None

    def _capture_callback(indata, frames, time_info, status):
        global _stream_amplitude, _stream_peak
        if _stream_stop_event.is_set():
            raise sd.CallbackStop()

        # Pass-through to speakers
        if _stream_output_stream is not None and _stream_output_stream.active:
            try:
                _stream_output_stream.write(indata.copy())
            except Exception:
                pass

        # Compute RMS amplitude (mono-mix if stereo)
        if indata.shape[1] > 1:
            mono = indata.mean(axis=1)
        else:
            mono = indata[:, 0]
        rms = np.sqrt(np.mean(mono ** 2))

        # Adaptive peak tracking (slowly decays, instantly rises)
        if rms > _stream_peak:
            _stream_peak = rms
        else:
            _stream_peak = max(0.001, _stream_peak * 0.9995)  # slow decay

        # Normalize to 0.0 - 1.0 with adaptive peak
        normalized = min(1.0, rms / _stream_peak)

        # Exponential smoothing for flicker reduction
        _stream_amplitude = STREAM_SMOOTHING * _stream_amplitude + (1 - STREAM_SMOOTHING) * normalized

    try:
        _stream_capture_stream = sd.InputStream(
            device=dev_idx,
            samplerate=sr,
            channels=channels,
            dtype='float32',
            blocksize=STREAM_BLOCK_SIZE,
            latency='low',
            callback=_capture_callback,
        )
        _stream_capture_stream.start()
        print(f"[stream] mic/line-in capture active -- amplitude → UDP")
        return True
    except Exception as e:
        print(f"[stream ERROR] failed to open input stream: {e}")
        if _stream_output_stream is not None:
            try:
                _stream_output_stream.stop()
                _stream_output_stream.close()
            except Exception:
                pass
            _stream_output_stream = None
        return False


def _stop_stream_capture():
    """Cleanly shuts down the stream capture and speaker pass-through."""
    global _stream_capture_stream, _stream_output_stream, _stream_amplitude
    _stream_stop_event.set()
    if _stream_capture_stream is not None:
        try:
            _stream_capture_stream.stop()
            _stream_capture_stream.close()
        except Exception:
            pass
        _stream_capture_stream = None
    if _stream_output_stream is not None:
        try:
            _stream_output_stream.stop()
            _stream_output_stream.close()
        except Exception:
            pass
        _stream_output_stream = None
    _stream_amplitude = 0.0
    print("[stream] capture stopped")


def switch_mode(target):
    """Switch between normal and stream modes.
    target: 'normal', 'stream', or 'toggle'."""
    global _server_mode
    if target == "toggle":
        target = "stream" if _server_mode == "normal" else "normal"
    if target == _server_mode:
        print(f"[mode] already in {_server_mode} mode")
        return _server_mode

    if target == "stream":
        # Stop any normal-mode playback
        pause_playback()
        stop_active_audio()
        print("[mode] normal → stream (stopping internal playback, starting capture)")
        if _start_stream_capture():
            _server_mode = "stream"
        else:
            print("[mode] stream capture failed -- staying in normal mode")
            resume_playback()
    elif target == "normal":
        print("[mode] stream → normal (stopping capture)")
        _stop_stream_capture()
        _server_mode = "normal"
    else:
        print(f"[mode] unknown target '{target}'")

    # Broadcast mode change to all connected WebSocket clients
    _broadcast_mode()
    return _server_mode


def _broadcast_mode():
    """Notify all connected WebSocket clients of the current mode."""
    msg = json.dumps({"status": "mode_changed", "mode": _server_mode})
    for ws in list(_connected_clients):
        try:
            asyncio.run_coroutine_threadsafe(
                ws.send(msg),
                _ws_event_loop
            )
        except Exception:
            pass


_ws_event_loop = None  # set when the WS server starts
DIM_COLOR = np.array([55, 38, 20])
BRIGHT_COLOR = np.array([255, 195, 110])

SCALE = 0.55
BLUR_RADIUS = 12
HOP = 512


# ---------------------------------------------------------------
# Image compositing
# ---------------------------------------------------------------
# Precomputed glow structures for zero-allocation, ultra-fast rendering
_PRECOMPUTED = {
    "panel_masks": {},
    "panel_glow": {},
    "center_glow": None,
    "dim_f": DIM_COLOR.astype(np.float32),
    "diff_f": (BRIGHT_COLOR - DIM_COLOR).astype(np.float32),
}


def yellow_fill_mask(crop_arr):
    R, G, B = crop_arr[:, :, 0].astype(int), crop_arr[:, :, 1].astype(int), crop_arr[:, :, 2].astype(int)
    return (R > 150) & (G > 120) & (B < 150) & (R - B > 40)


def load_base(photo_path):
    img = Image.open(photo_path).convert("RGB")
    w, h = img.size
    small = img.resize((int(w * SCALE), int(h * SCALE)))
    base_arr = np.array(small)
    H, W = base_arr.shape[:2]

    scaled_panels = {name: tuple(int(v * SCALE) for v in box) for name, box in PANELS.items()}
    scaled_center = tuple(int(v * SCALE) for v in CENTER_BOX)

    # Precompute panel masks and blur glow maps ONCE at startup
    print("Precomputing panel glow maps for high-FPS preview ...")
    t0 = time.time()
    for name, (x0, y0, x1, y1) in scaled_panels.items():
        crop = base_arr[y0:y1, x0:x1]
        mask = yellow_fill_mask(crop)
        _PRECOMPUTED["panel_masks"][name] = mask

        # Glow unit mask
        glow_src = np.zeros((y1 - y0, x1 - x0, 3), dtype=np.uint8)
        glow_src[mask] = BRIGHT_COLOR.astype(np.uint8)
        glow_img = Image.fromarray(glow_src).filter(ImageFilter.GaussianBlur(radius=BLUR_RADIUS))
        big_glow = Image.new("RGB", (W, H), (0, 0, 0))
        big_glow.paste(glow_img, (x0, y0))
        big_glow = big_glow.filter(ImageFilter.GaussianBlur(radius=BLUR_RADIUS))
        # Store as float32 normalized (scaled by 0.5 blur factor)
        _PRECOMPUTED["panel_glow"][name] = np.array(big_glow, dtype=np.float32) * (0.5 / 255.0)

    # Precompute center box glow map
    cx0, cy0, cx1, cy1 = scaled_center
    c_src = np.full((cy1 - cy0, cx1 - cx0, 3), BRIGHT_COLOR, dtype=np.uint8)
    cg = Image.fromarray(c_src).filter(ImageFilter.GaussianBlur(radius=BLUR_RADIUS))
    c_bg = Image.new("RGB", (W, H), (0, 0, 0))
    c_bg.paste(cg, (cx0, cy0))
    c_bg = c_bg.filter(ImageFilter.GaussianBlur(radius=int(BLUR_RADIUS * 1.5)))
    _PRECOMPUTED["center_glow"] = np.array(c_bg, dtype=np.float32) * (0.35 / 255.0)
    print(f"Glow maps precomputed in {time.time()-t0:.2f}s -- preview rendering accelerated!")

    return base_arr, scaled_panels, scaled_center


def compute_frame(base_arr, panels, center_box, brightness, blackout=False, center_brightness=FLOOR):
    """Ultra-fast frame compositing using precomputed glow maps and vectorized blending."""
    H, W = base_arr.shape[:2]
    out = base_arr.copy()
    glow = np.zeros((H, W, 3), dtype=np.float32)
    dim_f = _PRECOMPUTED["dim_f"]
    diff_f = _PRECOMPUTED["diff_f"]

    for name, (x0, y0, x1, y1) in panels.items():
        b = 0.0 if blackout else brightness.get(name, FLOOR)
        m = _PRECOMPUTED["panel_masks"].get(name)
        if m is not None:
            fill_color = (dim_f + diff_f * b).astype(np.uint8)
            out[y0:y1, x0:x1][m] = fill_color
        if b > 0.02:
            p_glow = _PRECOMPUTED["panel_glow"].get(name)
            if p_glow is not None:
                glow += p_glow * (b * b)

    cb = 0.0 if blackout else center_brightness
    if cb > 0.02 and _PRECOMPUTED["center_glow"] is not None:
        glow += _PRECOMPUTED["center_glow"] * (cb * cb)

    # Vectorized fast screen blend: 255 - (255 - out) * (1 - glow)
    np.clip(glow, 0.0, 1.0, out=glow)
    inv_glow = 1.0 - glow
    final = 255.0 - (255.0 - out) * inv_glow
    return np.clip(final, 0, 255).astype(np.uint8)


def normalize_band(values):
    ref = np.percentile(values, 95)
    if ref <= 1e-12:
        return np.zeros_like(values)
    return np.clip(values / ref, 0, 1)

def ensure_wav(path):
    """Converts any audio file to WAV using a bundled, self-contained ffmpeg
    binary (via imageio-ffmpeg) -- no system ffmpeg install or PATH setup
    needed. This sidesteps soundfile/libsndfile MP3 support issues entirely."""
    if path.lower().endswith(".wav"):
        return path
    import imageio_ffmpeg
    import subprocess
    import tempfile
    import os

    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    out_path = os.path.join(tempfile.gettempdir(), "sequence_audition_temp.wav")
    print(f"Converting {path} to WAV (one-time, using bundled ffmpeg)...")
    result = subprocess.run(
        [ffmpeg_exe, "-y", "-i", path, "-ar", "22050", "-ac", "1", out_path],
        capture_output=True, text=True
    )
    if result.returncode != 0:
        print(result.stderr[-2000:])
        raise RuntimeError("Conversion failed -- see ffmpeg output above")
    return out_path


def analyze_track(path):
    """Loads and analyzes the WHOLE track using librosa for real tempo/beat
    tracking (steadier and more accurate than plain peak-picking), while
    playback still uses the proven sounddevice approach (see start_audio)."""
    import librosa

    print(f"Analyzing {path} ... (one-time, ~15-30s)")
    t0 = time.time()
    y, sr = librosa.load(path, sr=None, mono=True)
    if np.max(np.abs(y)) > 0:
        y = y / np.max(np.abs(y))
    duration = len(y) / sr
    n_fft = 1024

    D = librosa.stft(y, n_fft=n_fft, hop_length=HOP, window="hann")
    magnitude = np.abs(D)
    freqs = librosa.fft_frequencies(sr=sr, n_fft=n_fft)
    num_frames = magnitude.shape[1]

    def band(fmin, fmax):
        mask = (freqs >= fmin) & (freqs < fmax)
        return np.sqrt(np.mean(magnitude[mask, :] ** 2, axis=0)) if mask.any() else np.zeros(num_frames)

    low_norm = normalize_band(band(20, 250))
    mid_norm = normalize_band(band(250, 2000))
    high_norm = normalize_band(band(2000, 16000))
    vocal_norm = normalize_band(band(300, 3000))
    overall_norm = normalize_band(0.45 * low_norm + 0.35 * mid_norm + 0.20 * high_norm)

    # Real tempo/beat tracking (dynamic-programming beat grid, not just peak-picking)
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP, aggregate=np.mean)
    if len(onset_env) < num_frames:
        onset_env = np.pad(onset_env, (0, num_frames - len(onset_env)))
    else:
        onset_env = onset_env[:num_frames]
    tempo, beat_frames = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=HOP)
    beat_frames = np.asarray(beat_frames, dtype=int)
    beat_frames = beat_frames[(beat_frames >= 0) & (beat_frames < num_frames)]
    bpm = float(np.asarray(tempo).reshape(-1)[0]) if np.asarray(tempo).size else 0.0

    onset_norm = normalize_band(onset_env)
    beat_strength = np.zeros(num_frames)
    DECAY_FRAMES = 6
    for bf in beat_frames:
        strength = onset_norm[bf]
        for k in range(DECAY_FRAMES):
            j = bf + k
            if j >= num_frames:
                break
            decay = np.exp(-k / (DECAY_FRAMES / 3.0))
            beat_strength[j] = max(beat_strength[j], strength * decay)
    beat_strength = np.clip(beat_strength, 0, 1)

    # Transient detection -- rolling-median baseline subtraction
    kernel, pad = 9, 4
    padded = np.pad(onset_env, (pad, pad), mode="edge")
    rolling_baseline = np.array([np.median(padded[i:i + kernel]) for i in range(num_frames)])
    transient_raw = np.maximum(onset_env - rolling_baseline, 0)
    transient_norm = normalize_band(transient_raw)
    transient_strength = np.where(transient_norm >= 0.18, transient_norm, 0)
    if transient_strength.max() > 0:
        transient_strength = transient_strength / transient_strength.max()

    # Spectral centroid (brightness of the sound -- bassy vs trebly)
    centroid = librosa.feature.spectral_centroid(y=y, sr=sr, n_fft=n_fft, hop_length=HOP)[0]
    centroid_norm = normalize_band(centroid)

    # Crescendo / drop trend via fast vs slow moving average
    def moving_avg(x, w):
        w = max(1, w)
        k = np.ones(w) / w
        return np.convolve(x, k, mode="same")
    frames_per_sec = sr / HOP
    fast_avg = moving_avg(overall_norm, int(0.6 * frames_per_sec))
    slow_avg = moving_avg(overall_norm, int(4.0 * frames_per_sec))
    crescendo_raw = np.clip(fast_avg - slow_avg, 0, None)
    crescendo_norm = normalize_band(crescendo_raw) if crescendo_raw.max() > 0 else crescendo_raw
    drop_raw = np.clip(slow_avg - fast_avg, 0, None)
    drop_norm = normalize_band(drop_raw) if drop_raw.max() > 0 else drop_raw
    drop_strength = np.where(drop_norm > 0.6, drop_norm, 0)

    print(f"Analysis done in {time.time()-t0:.1f}s -- tempo ~{bpm:.0f} BPM, "
          f"{len(beat_frames)} beats detected, duration {duration:.0f}s")

    return dict(
        y=y, sr=sr, duration=duration, num_frames=num_frames,
        low=low_norm, mid=mid_norm, high=high_norm, vocal=vocal_norm, overall=overall_norm,
        beat=beat_strength, transient=transient_strength, centroid=centroid_norm,
        crescendo=crescendo_norm, drop=drop_strength,
    )


def frame_index(t, data):
    idx = int(t * data["sr"] / HOP)
    return int(np.clip(idx, 0, data["num_frames"] - 1))


# ---------------------------------------------------------------
# Audio playback -- sounddevice streaming, same proven approach as
# the original scripts (no pygame).
# ---------------------------------------------------------------
playback_time = {"t": 0.0}

_playback_paused = threading.Event()
_active_audio_stream = None
_active_audio_proc = None
_active_audio_lock = threading.Lock()


def stop_active_audio():
    """Immediately stops and closes any active audio stream or fallback process with zero lag."""
    global _active_audio_stream, _active_audio_proc
    with _active_audio_lock:
        if _active_audio_stream is not None:
            try:
                _active_audio_stream.stop()
                _active_audio_stream.close()
            except Exception:
                pass
            _active_audio_stream = None
        if _active_audio_proc is not None:
            try:
                _active_audio_proc.terminate()
            except Exception:
                pass
            _active_audio_proc = None


def start_audio(data, stop_event, start_pos_sec=0.0):
    global _active_audio_stream
    y, sr = data["y"], data["sr"]
    pos = [int(max(0.0, start_pos_sec) * sr)]
    pos[0] = max(0, min(pos[0], len(y) - 1))
    playback_time["t"] = pos[0] / sr

    # Stop any previous audio stream immediately
    stop_active_audio()

    # 1. Low-latency sounddevice callback mode (sample-accurate real-time DAC sync)
    try:
        import sounddevice as sd

        def callback(outdata, frames, time_info, status):
            if stop_event.is_set():
                outdata.fill(0)
                raise sd.CallbackStop()

            if _playback_paused.is_set():
                outdata.fill(0)
                return

            curr = pos[0]
            remaining = len(y) - curr
            if remaining <= 0:
                outdata.fill(0)
                raise sd.CallbackStop()

            chunk_len = min(frames, remaining)
            outdata[:chunk_len, 0] = y[curr:curr + chunk_len]
            if chunk_len < frames:
                outdata[chunk_len:].fill(0)

            pos[0] += chunk_len
            # In callback mode, pos[0] corresponds to the hardware playback buffer (< 20ms)
            playback_time["t"] = pos[0] / sr

        # blocksize=512 at 22050Hz is ~23ms; at 44100Hz is ~11ms.
        # latency='low' configures hardware for minimal buffering.
        stream = sd.OutputStream(
            samplerate=sr,
            channels=1,
            dtype="float32",
            blocksize=512,
            latency="low",
            callback=callback,
        )
        stream.start()

        with _active_audio_lock:
            _active_audio_stream = stream

        def watcher():
            while stream.active and not stop_event.is_set():
                time.sleep(0.05)
            try:
                stream.stop()
                stream.close()
            except Exception:
                pass

        threading.Thread(target=watcher, daemon=True, name="AudioStreamWatcher").start()
        return
    except (OSError, ImportError):
        pass

    # 2. Low-latency native Linux fallback (paplay / aplay)
    import subprocess
    import shutil

    player_cmd = None
    CHUNK = 512
    if shutil.which("paplay"):
        # Explicit 30ms latency buffer (instead of default 2000ms PulseAudio buffer)
        player_cmd = ["paplay", "--raw", f"--rate={sr}", "--channels=1", "--format=float32ne", "--latency-msec=30"]
    elif shutil.which("aplay"):
        # Explicit small 1024-frame buffer (instead of default large multi-second ALSA buffer)
        player_cmd = ["aplay", "-q", "-f", "FLOAT_LE", "-c", "1", "-r", str(sr), "--buffer-size=1024"]

    if player_cmd is not None:
        def player_pipe():
            global _active_audio_proc
            try:
                proc = subprocess.Popen(player_cmd, stdin=subprocess.PIPE)
                with _active_audio_lock:
                    _active_audio_proc = proc
                while pos[0] < len(y):
                    if stop_event.is_set() or proc.poll() is not None:
                        break
                    if _playback_paused.is_set():
                        time.sleep(0.01)
                        continue
                    chunk = y[pos[0]:pos[0] + CHUNK].astype(np.float32)
                    if len(chunk) == 0:
                        break
                    proc.stdin.write(chunk.tobytes())
                    proc.stdin.flush()
                    pos[0] += CHUNK
                    playback_time["t"] = pos[0] / sr
                try:
                    proc.stdin.close()
                    proc.terminate()
                except Exception:
                    pass
                with _active_audio_lock:
                    if _active_audio_proc is proc:
                        _active_audio_proc = None
            except Exception as e:
                print(f"[audio error {player_cmd[0]}] {e}")

        threading.Thread(target=player_pipe, daemon=True, name="AudioPipePlayer").start()
        return

    # 3. Virtual playback timer if no audio output device is present
    print("[audio warning] No audio output driver available. Advancing clock in preview-only mode.")
    def timer_runner():
        while pos[0] < len(y) and not stop_event.is_set():
            if not _playback_paused.is_set():
                pos[0] += int(sr * 0.025)
                playback_time["t"] = pos[0] / sr
            time.sleep(0.025)
    threading.Thread(target=timer_runner, daemon=True).start()


# ---------------------------------------------------------------
# Multi-track library -- pre-analyzed at startup, switched between by
# the operator's "Start Show" click (start_event), NOT by when this
# script happens to launch. Event names must match the web UI's event
# tab names exactly.
# ---------------------------------------------------------------
TRACK_LIBRARY = {}       # name -> analyzed data dict
ACTIVE = {"name": None}  # which track is currently playing
_playback_stop = threading.Event()


AUDIO_BASE_DIR = None  # Configured via --audio-dir or AUDIO_DIR env var


def resolve_audio_path(raw_path):
    """Smart cross-platform audio path resolver.
    Handles:
      - Direct existing paths on the local filesystem
      - Legacy hardcoded Windows paths (e.g. C:\\Desktop\\Maathu\\...\\Vocal audio\\song.wav)
      - Relative subpaths (e.g. Vocal audio/song.wav, Dance audio/track.wav)
      - Plain filenames (e.g. song.wav)
    Searches in:
      - --audio-dir / AUDIO_DIR (if set)
      - Current working directory and its subdirectories (Vocal audio, Dance audio, audio, tracks)
      - Directory containing this script and its subdirectories
    """
    if not raw_path or not str(raw_path).strip():
        raise FileNotFoundError("Empty audio path provided.")

    clean_path = str(raw_path).strip().strip('"\'')

    # 1. Direct path check (exact match on this OS)
    if os.path.exists(clean_path) and os.path.isfile(clean_path):
        return os.path.abspath(clean_path)

    # 2. Extract relative subpaths and filename
    norm_path = clean_path.replace("\\", "/")
    filename = os.path.basename(norm_path)

    subpaths = []
    # If path contains known folders like "Vocal audio" or "Dance audio", slice from there
    lower_norm = norm_path.lower()
    for marker in ["vocal audio", "dance audio", "audio", "tracks"]:
        idx = lower_norm.find(marker + "/")
        if idx != -1:
            subpaths.append(norm_path[idx:])

    # Add parent_dir/filename
    parts = [p for p in norm_path.split("/") if p]
    if len(parts) >= 2:
        subpaths.append(f"{parts[-2]}/{parts[-1]}")
    subpaths.append(filename)

    # Candidate root search directories
    script_dir = os.path.dirname(os.path.abspath(__file__))
    candidate_roots = []
    if AUDIO_BASE_DIR and os.path.exists(AUDIO_BASE_DIR):
        candidate_roots.append(AUDIO_BASE_DIR)
    env_dir = os.environ.get("AUDIO_DIR")
    if env_dir and os.path.exists(env_dir):
        candidate_roots.append(env_dir)

    cwd = os.getcwd()
    candidate_roots.extend([
        cwd,
        script_dir,
        os.path.join(cwd, "Vocal audio"),
        os.path.join(cwd, "Dance audio"),
        os.path.join(cwd, "audio"),
        os.path.join(script_dir, "Vocal audio"),
        os.path.join(script_dir, "Dance audio"),
        os.path.join(script_dir, "audio"),
    ])

    seen_roots = set()
    unique_roots = []
    for r in candidate_roots:
        norm_r = os.path.normpath(r)
        if norm_r not in seen_roots and os.path.isdir(norm_r):
            seen_roots.add(norm_r)
            unique_roots.append(norm_r)

    # 3. Check combinations of roots and subpaths
    for root in unique_roots:
        for sub in subpaths:
            candidate = os.path.normpath(os.path.join(root, sub.replace("/", os.sep)))
            if os.path.exists(candidate) and os.path.isfile(candidate):
                print(f"[path resolved] '{clean_path}' -> '{candidate}'")
                return candidate

        # Case-insensitive direct filename check inside this directory
        try:
            for entry in os.listdir(root):
                if entry.lower() == filename.lower():
                    candidate = os.path.normpath(os.path.join(root, entry))
                    if os.path.isfile(candidate):
                        print(f"[path resolved (case-insensitive)] '{clean_path}' -> '{candidate}'")
                        return candidate
        except OSError:
            pass

    # 4. Shallow recursive search in current directory and script directory
    for search_base in [cwd, script_dir, AUDIO_BASE_DIR]:
        if search_base and os.path.isdir(search_base):
            for root, dirs, files in os.walk(search_base):
                for f in files:
                    if f.lower() == filename.lower():
                        candidate = os.path.normpath(os.path.join(root, f))
                        print(f"[path resolved (found in {root})] '{clean_path}' -> '{candidate}'")
                        return candidate

    # 5. Not found anywhere
    searched_str = ", ".join(unique_roots[:4])
    raise FileNotFoundError(
        f"Audio file '{filename}' not found on host PC. "
        f"Searched in: [{searched_str}]. "
        f"Please place '{filename}' in the server folder or specify --audio-dir."
    )


def get_or_analyze_track(source_path):
    """Loads pre-analyzed audio features from cache (.npz) if available.
    Otherwise converts to WAV, runs librosa analysis, and saves to cache."""
    resolved_path = resolve_audio_path(source_path)
    cache_path = resolved_path + ".analysis.npz"

    # 1. Check if cache exists and is fresh
    if os.path.exists(cache_path):
        try:
            if not os.path.exists(resolved_path) or os.path.getmtime(cache_path) >= os.path.getmtime(resolved_path):
                t0 = time.time()
                with np.load(cache_path) as cached:
                    data = {k: cached[k] for k in cached.files}
                data["sr"] = int(data["sr"])
                data["duration"] = float(data["duration"])
                data["num_frames"] = int(data["num_frames"])
                print(f"[cache hit] Loaded preprocessed analysis for '{resolved_path}' in {time.time()-t0:.2f}s (duration {data['duration']:.0f}s)")
                return data
        except Exception as e:
            print(f"[cache read warning] {e} -- will re-analyze")

    # 2. Analyze from scratch
    wav_path = ensure_wav(resolved_path)
    data = analyze_track(wav_path)

    # 3. Save to disk cache
    try:
        np.savez_compressed(cache_path, **data)
        print(f"[cache saved] Preprocessed audio saved to {cache_path}")
    except Exception as e:
        print(f"[cache write error] {e}")

    return data


def load_track_library(track_specs):
    for spec in track_specs:
        if "=" not in spec:
            print(f"[error] --tracks entry '{spec}' must be in the form Name=path/to/file.mp3")
            sys.exit(1)
        name, path = spec.split("=", 1)
        print(f"Loading '{name}' ({path}) ...")
        TRACK_LIBRARY[name] = get_or_analyze_track(path)
    print(f"\nLibrary ready: {list(TRACK_LIBRARY.keys())}\n")


def load_tracks_from_file(path):
    """Reads a simple text file, one 'Name=path/to/file' per line. Blank
    lines and lines starting with # are ignored. Far more robust than a
    giant command line for many tracks -- no quoting/line-continuation
    issues, and paths can contain spaces freely."""
    specs = []
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                specs.append(line)
    except FileNotFoundError:
        print(f"[error] --tracks-file not found: {path}")
        sys.exit(1)
    load_track_library(specs)


_pause_started_at = {"t": None}


def pause_playback():
    if not _playback_paused.is_set():
        _playback_paused.set()
        _pause_started_at["t"] = time.monotonic()
        print("[paused] audio silenced, sequence timing frozen")


def resume_playback():
    if _playback_paused.is_set():
        if _pause_started_at["t"] is not None:
            paused_duration = time.monotonic() - _pause_started_at["t"]
            CURRENT["switch_t"] += paused_duration  # so held-stage timing doesn't jump ahead
        _playback_paused.clear()
        print("[resumed]")


def reset_event_playback():
    global _playback_stop
    _playback_stop.set()
    stop_active_audio()
    _playback_paused.set()
    playback_time["t"] = 0.0
    _switch_to("Baseline / Idle", seq_baseline)
    print("[reset] playback stopped and timeline reset to 0.0s")


def resolve_track_name(name):
    """Case/whitespace-tolerant lookup into TRACK_LIBRARY. Returns the real
    key if found, else None."""
    requested = (name or "").strip()
    if not requested:
        return list(TRACK_LIBRARY.keys())[0] if len(TRACK_LIBRARY) == 1 else None

    # Exact case-insensitive match
    for key in TRACK_LIBRARY:
        if key.strip().lower() == requested.lower():
            return key

    # Substring / partial match (e.g. track filename in event name or vice versa)
    req_base = os.path.basename(requested.replace("\\", "/")).lower()
    for key in TRACK_LIBRARY:
        key_base = os.path.basename(key.replace("\\", "/")).lower()
        if req_base in key_base or key_base in req_base or req_base in key.lower() or requested.lower() in key.lower():
            return key

    if len(TRACK_LIBRARY) == 1:
        return list(TRACK_LIBRARY.keys())[0]
    return None


def start_event(name):
    global _playback_stop
    match = resolve_track_name(name)
    if match is None:
        print(f"[error] unknown event '{name}'. Known events: {list(TRACK_LIBRARY.keys())}")
        return
    _playback_stop.set()      # stop whatever was playing before
    time.sleep(0.05)
    _playback_stop = threading.Event()
    playback_time["t"] = 0.0
    _playback_paused.clear()
    ACTIVE["name"] = match
    _switch_to("Baseline / Idle", seq_baseline)
    start_audio(TRACK_LIBRARY[match], _playback_stop)
    print(f"[event started] {match}")


def preview_portion(event_name, sequence_id, label, start_sec):
    """Independently plays ONE portion from ANY event -- seeks that event's
    audio to the portion's start time and applies its sequence, regardless
    of whatever else was previously active. Lets you audition any single
    cue from any song without running that whole event from 0."""
    global _playback_stop
    match = resolve_track_name(event_name)
    if match is None:
        print(f"[preview error] unknown event '{event_name}'. Known events: {list(TRACK_LIBRARY.keys())}")
        return
    seq_label, fn = SEQ_MAP.get(sequence_id, SEQ_MAP["BASELINE"])
    _playback_stop.set()
    time.sleep(0.05)
    _playback_stop = threading.Event()
    _playback_paused.clear()
    ACTIVE["name"] = match
    _switch_to(f"[PREVIEW] {label or seq_label} -- {seq_label}", fn)
    start_audio(TRACK_LIBRARY[match], _playback_stop, start_pos_sec=float(start_sec or 0))
    print(f"[preview] {match} @ {start_sec:.0f}s -- {seq_label}")


def seq_baseline(i, data, local_t):
    return {}, False, FLOOR


HOLD_SECONDS = 3.0        # how long each stage stays visually steady
TRANSITION_SECONDS = 1.2  # how long the smooth crossfade into the next stage takes
BRIGHT_LEVEL = 0.85       # steady plateau intensity (leaves a little headroom below full)


def held_stage_crossfade(local_t, stage_fn, num_stages):
    """Cycles through `num_stages` states, each held steady for HOLD_SECONDS,
    smoothly crossfading into the next over the last TRANSITION_SECONDS of
    each hold -- instead of jumping instantly on every beat.
    stage_fn(idx) must return a full brightness dict for that stage."""
    cycle_pos = (local_t / HOLD_SECONDS)
    stage_idx = int(cycle_pos) % num_stages
    next_idx = (stage_idx + 1) % num_stages
    local_frac = cycle_pos % 1.0  # 0..1 progress through this stage's hold
    trans_frac = TRANSITION_SECONDS / HOLD_SECONDS

    cur = stage_fn(stage_idx)
    if local_frac > 1 - trans_frac:
        blend = (local_frac - (1 - trans_frac)) / trans_frac  # 0..1
        nxt = stage_fn(next_idx)
        merged = {}
        for p in set(cur) | set(nxt):
            merged[p] = cur.get(p, FLOOR) * (1 - blend) + nxt.get(p, FLOOR) * blend
        return merged
    return cur


def seq_depth_sweep(i, data, local_t):
    def stage_fn(idx):
        tier = ["front", "mid", "back"][idx]
        return {p: FLOOR + (1 - FLOOR) * BRIGHT_LEVEL for p in PAIRS[tier]}
    b = held_stage_crossfade(local_t, stage_fn, 3)
    return b, False, FLOOR


def seq_lr_alternate(i, data, local_t):
    sides = [LEFT_PANELS, RIGHT_PANELS]
    def stage_fn(idx):
        return {p: FLOOR + (1 - FLOOR) * BRIGHT_LEVEL for p in sides[idx]}
    b = held_stage_crossfade(local_t, stage_fn, 2)
    return b, False, FLOOR


def seq_chase(i, data, local_t):
    def stage_fn(idx):
        return {CHASE_ORDER[idx]: FLOOR + (1 - FLOOR) * BRIGHT_LEVEL}
    b = held_stage_crossfade(local_t, stage_fn, len(CHASE_ORDER))
    return b, False, FLOOR


def seq_all_pulse(i, data, local_t):
    amp = data["overall"][i]
    return {name: FLOOR + (1 - FLOOR) * amp for name in PANELS}, False, FLOOR + (1 - FLOOR) * amp * 0.5


def seq_multiband(i, data, local_t):
    low, mid, high = data["low"][i], data["mid"][i], data["high"][i]
    b = {}
    for p in PAIRS["front"]:
        b[p] = FLOOR + (1 - FLOOR) * low
    for p in PAIRS["mid"]:
        b[p] = FLOOR + (1 - FLOOR) * mid
    for p in PAIRS["back"]:
        b[p] = FLOOR + (1 - FLOOR) * high
    return b, False, FLOOR


def seq_ember(i, data, local_t):
    """Low, slow breathing glow -- offset slightly per depth tier so it
    reads as a gentle traveling ripple, not one flat synchronized pulse."""
    tier_phase = {"back": 0.0, "mid": 0.7, "front": 1.4}
    b = {}
    for tier, phase in tier_phase.items():
        breathe = 0.06 + 0.04 * np.sin(2 * np.pi * local_t / 6.0 + phase)
        for p in PAIRS[tier]:
            b[p] = breathe
    center_breathe = 0.06 + 0.04 * np.sin(2 * np.pi * local_t / 6.0 + 0.35)
    return b, False, center_breathe


def seq_blackout(i, data, local_t):
    return {}, True, 0.0


def seq_dynamics(i, data, local_t):
    """Combines build and drop into one sequence with real spatial shape,
    instead of the whole stage flatly brightening/dimming together.
    Rising energy: cascades outward from the back tier toward the front,
    front reacts more mutedly -- reads as depth, not a flat blink.
    Sudden drop: collapses back-to-front, front/center linger longest --
    reads as darkness closing in, not a uniform dip."""
    crescendo = data["crescendo"][i]
    drop = data["drop"][i]

    if drop > 0.05:
        b = {}
        for p in PAIRS["back"]:
            b[p] = FLOOR * (1 - drop)
        for p in PAIRS["mid"]:
            b[p] = FLOOR * (1 - drop * 0.6)
        for p in PAIRS["front"]:
            b[p] = FLOOR * (1 - drop * 0.3)
        center = FLOOR * (1 - drop * 0.3)
        return b, False, center

    b = {}
    for p in PAIRS["back"]:
        b[p] = FLOOR + (1 - FLOOR) * crescendo
    for p in PAIRS["mid"]:
        b[p] = FLOOR + (1 - FLOOR) * crescendo * 0.75
    for p in PAIRS["front"]:
        b[p] = FLOOR + (1 - FLOOR) * crescendo * 0.5
    center = FLOOR + (1 - FLOOR) * crescendo * 0.5
    return b, False, center


def seq_centroid_sweep(i, data, local_t):
    """A single soft glow point that slides continuously between back
    (bassy) and front (trebly), with a falloff -- normally only one
    zone is lit at a time. Mechanically distinct from Multiband Pairs,
    where multiple pairs can be independently bright simultaneously."""
    pos = data["centroid"][i]  # 0 = bassy -> back, 1 = trebly -> front
    tier_positions = {"back": 0.0, "mid": 0.5, "front": 1.0}
    sigma = 0.28
    b = {}
    for tier, center_pos in tier_positions.items():
        w = np.exp(-((pos - center_pos) / sigma) ** 2)
        for p in PAIRS[tier]:
            b[p] = FLOOR + (1 - FLOOR) * w
    return b, False, FLOOR


def seq_vocal_spotlight(i, data, local_t):
    vocal = data["vocal"][i]
    center = FLOOR + (1 - FLOOR) * vocal
    side = {name: FLOOR + (1 - FLOOR) * vocal * 0.3 for name in PANELS}
    return side, False, center


LR_FILL_ORDER = ["L_front", "L_back", "L_mid", "R_front", "R_mid", "R_back"]  # true left-to-right by screen position


def seq_building_pairs(i, data, local_t):
    """Cumulative build: front pair (2) -> +mid pair (4) -> +back pair (6),
    each stage held steady for HOLD_SECONDS with a smooth crossfade between."""
    tier_stages = [["front"], ["front", "mid"], ["front", "mid", "back"]]
    def stage_fn(idx):
        b = {}
        for tier in tier_stages[idx]:
            for p in PAIRS[tier]:
                b[p] = FLOOR + (1 - FLOOR) * BRIGHT_LEVEL
        return b
    b = held_stage_crossfade(local_t, stage_fn, 3)
    return b, False, FLOOR


def seq_lr_fill(i, data, local_t):
    """Panels light up one at a time in true left-to-right order and STAY
    lit (cumulative), filling up then draining back down -- each count
    held steady with a smooth crossfade into the next."""
    cycle_len = 2 * len(LR_FILL_ORDER)

    def stage_fn(idx):
        count = idx if idx <= len(LR_FILL_ORDER) else cycle_len - idx
        return {LR_FILL_ORDER[j]: FLOOR + (1 - FLOOR) * BRIGHT_LEVEL for j in range(count)}

    b = held_stage_crossfade(local_t, stage_fn, cycle_len)
    return b, False, FLOOR



# ---------------------------------------------------------------
# Sequence map -- matches the ids sent by backdrop_cue_controller.html
# ---------------------------------------------------------------
def seq_vocal_centroid_combo(i, data, local_t):
    """Center panel driven by vocal presence, while the side pairs run
    the Spectral Centroid Sweep -- the opening section's combo."""
    vocal = data["vocal"][i]
    center = FLOOR + (1 - FLOOR) * vocal
    pos = data["centroid"][i]
    tier_positions = {"back": 0.0, "mid": 0.5, "front": 1.0}
    sigma = 0.28
    b = {}
    for tier, cpos in tier_positions.items():
        w = np.exp(-((pos - cpos) / sigma) ** 2)
        for p in PAIRS[tier]:
            b[p] = FLOOR + (1 - FLOOR) * w
    return b, False, center


SEQ_MAP = {
    "BASELINE":       ("Baseline / Idle", seq_baseline),
    "BLACKOUT":       ("Blackout (hard)", seq_blackout),
    "DEPTH_SWEEP":    ("Depth-Pair Sweep", seq_depth_sweep),
    "LR_ALTERNATE":   ("Left <-> Right Alternate", seq_lr_alternate),
    "CHASE":          ("Chase", seq_chase),
    "ALL_PULSE":      ("All-Together Pulse", seq_all_pulse),
    "MULTIBAND":      ("Multiband Pairs", seq_multiband),
    "EMBER":          ("Ember", seq_ember),
    "DYNAMICS":       ("Dynamics (build/drop)", seq_dynamics),
    "CENTROID":       ("Spectral Centroid Sweep", seq_centroid_sweep),
    "VOCAL":          ("Vocal Spotlight", seq_vocal_spotlight),
    "VOCAL_CENTROID": ("Vocal Spotlight + Centroid", seq_vocal_centroid_combo),
    "BUILDING_PAIRS": ("Building Pairs (2->4->6)", seq_building_pairs),
    "LR_FILL":        ("Left-to-Right Fill", seq_lr_fill),
}

CURRENT = {"label": "Baseline / Idle", "fn": seq_baseline, "switch_t": time.monotonic()}
_connected_clients = set()


def _switch_to(label, fn):
    CURRENT["label"] = label
    CURRENT["fn"] = fn
    CURRENT["switch_t"] = time.monotonic()
    print(f"[{time.strftime('%H:%M:%S')}] -> {label}")


async def handle_load_track(websocket, path, event_name):
    """Loads/analyzes a track on demand from a path typed directly in the
    web UI, and registers it under the given event name -- so start_event
    and preview_portion (name-based) work with it immediately afterward.
    Runs the slow analysis in a background thread so it doesn't freeze
    this connection for the ~15-30s it takes."""
    try:
        await websocket.send(json.dumps({"status": "loading"}))
    except Exception:
        pass

    def _do_load():
        return get_or_analyze_track(path)

    try:
        data = await asyncio.to_thread(_do_load)
    except Exception as e:
        print(f"[load_track error] {path}: {e}")
        try:
            await websocket.send(json.dumps({"status": "load_error", "message": str(e)}))
        except Exception:
            pass
        return

    name = (event_name or path).strip()
    TRACK_LIBRARY[name] = data
    # Also register by cleaned basename so start_event/preview_portion can resolve by filename
    norm_path = path.replace("\\", "/")
    base_name = os.path.basename(norm_path)
    if base_name and base_name not in TRACK_LIBRARY:
        TRACK_LIBRARY[base_name] = data

    print(f"[load_track] '{name}' loaded from {path} (duration {data['duration']:.0f}s)")
    try:
        await websocket.send(json.dumps({
            "status": "track_ready",
            "path": path,
            "duration": data["duration"],
        }))
    except Exception:
        pass


async def ws_handler(websocket):
    _connected_clients.add(websocket)
    print(f"[web UI connected] ({len(_connected_clients)} total)")
    try:
        await websocket.send(json.dumps({"status": "mode_changed", "mode": _server_mode}))
    except Exception:
        pass
    try:
        async for raw in websocket:
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            cmd = msg.get("cmd")

            if cmd == "load_track":
                asyncio.create_task(handle_load_track(websocket, msg.get("path"), msg.get("event")))

            elif cmd == "start_event":
                start_event(msg.get("event"))

            elif cmd == "preview_portion":
                preview_portion(
                    msg.get("event"),
                    msg.get("sequence", "BASELINE"),
                    msg.get("label", ""),
                    msg.get("start", 0),
                )

            elif cmd == "pause_event":
                pause_playback()
            elif cmd == "reset_event":
                reset_event_playback()

            elif cmd == "resume_event":
                resume_playback()

            elif cmd == "trigger_portion":
                seq_id = msg.get("sequence", "BASELINE")
                label, fn = SEQ_MAP.get(seq_id, SEQ_MAP["BASELINE"])
                portion_label = msg.get("label", label)
                if ACTIVE["name"] is None and TRACK_LIBRARY:
                    matched = resolve_track_name(msg.get("event"))
                    if matched:
                        start_event(matched)
                _switch_to(f"{portion_label} ({label})", fn)

            elif cmd == "force_live_reactive":
                _switch_to("Live-Reactive Fallback (Multiband, driven by the real track)", seq_multiband)

            elif cmd == "blackout":
                _switch_to("Blackout", seq_blackout)

            elif cmd == "normal_mode":
                switch_mode("normal")

            elif cmd == "stream_mode":
                switch_mode("stream")

            elif cmd == "toggle_mode":
                switch_mode("toggle")

            elif cmd == "get_mode":
                try:
                    await websocket.send(json.dumps({"status": "mode_changed", "mode": _server_mode}))
                except Exception:
                    pass

            else:
                print(f"[unknown command] {msg}")
    finally:
        _connected_clients.discard(websocket)
        print(f"[web UI disconnected] ({len(_connected_clients)} total)")


def start_ws_server(host, port):
    def runner():
        global _ws_event_loop
        _ws_event_loop = asyncio.new_event_loop()
        asyncio.set_event_loop(_ws_event_loop)
        _ws_event_loop.run_until_complete(_serve_forever(host, port))
    threading.Thread(target=runner, daemon=True).start()


async def _serve_forever(host, port):
    async with websockets.serve(ws_handler, host, port):
        print(f"[ws] listening on ws://{host}:{port}")
        await asyncio.Future()


# ---------------------------------------------------------------
# Main -- live preview window, driven by whatever CURRENT holds
# ---------------------------------------------------------------
def main():
    global AUDIO_BASE_DIR

    parser = argparse.ArgumentParser()
    parser.add_argument("--photo", default="stage_photo.png")
    parser.add_argument("--audio-dir", "-a", default=None,
                         help="Root directory containing audio files or subdirectories "
                              "(Vocal audio, Dance audio, etc.).")
    parser.add_argument("--tracks", nargs="+", default=None,
                         help='one or more "EventName=path/to/file.mp3" pairs. '
                              'EventName must match the web UI event tab name exactly. '
                              'For more than a couple of tracks, use --tracks-file instead.')
    parser.add_argument("--tracks-file", default=None,
                         help="path to a text file with one 'EventName=path' per line "
                              "(blank lines and #-comments ignored). Recommended for many tracks.")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--esp32-ip", default=None,
                         help="IP address of the ESP32 to send brightness values to over UDP "
                              "(e.g. 192.168.1.42). Omit to run preview-only, same as before.")
    parser.add_argument("--esp32-port", type=int, default=5005,
                         help="UDP port the ESP32 sketch is listening on (default 5005, matches "
                              "the staged test sketches).")
    args = parser.parse_args()

    if args.audio_dir:
        AUDIO_BASE_DIR = os.path.abspath(args.audio_dir)
        print(f"[audio-dir] configured search root: {AUDIO_BASE_DIR}")

    init_udp_output(args.esp32_ip, args.esp32_port)

    base_arr, panels, center_box = load_base(args.photo)
    if args.tracks_file:
        load_tracks_from_file(args.tracks_file)
    elif args.tracks:
        load_track_library(args.tracks)
    else:
        print("No --tracks or --tracks-file given -- starting with an empty library.\n"
              "Load songs on the fly from the web UI's Live tab (paste a path, "
              "click 'Load & Play This Song'), or restart with --tracks-file to "
              "pre-load several at once.\n")
    start_ws_server(args.host, args.port)

    fig, ax = plt.subplots(figsize=(11, 6.8))
    fig.patch.set_facecolor("black")
    ax.axis("off")
    im = ax.imshow(base_arr)
    title = ax.set_title("", color="white", fontsize=14, pad=10)
    tclock = ax.text(0.99, 0.03, "", color="white", fontsize=11, ha="right",
                      transform=ax.transAxes, family="monospace")

    def update(frame_num):
        # --- Stream mode: amplitude-driven preview ---
        if _server_mode == "stream":
            amp = _stream_amplitude
            brightness = {name: FLOOR + (1 - FLOOR) * amp for name in PANELS}
            center_b = FLOOR + (1 - FLOOR) * amp * 0.5
            frame = compute_frame(base_arr, panels, center_box, brightness, blackout=False, center_brightness=center_b)
            im.set_data(frame)
            title.set_text(f"🔴 STREAM MODE -- amplitude {amp:.2f}")
            tclock.set_text("LIVE")
            return im, title, tclock

        # --- Normal mode: pre-analyzed playback ---
        data = TRACK_LIBRARY.get(ACTIVE["name"])
        if data is None:
            frame = compute_frame(base_arr, panels, center_box, {}, blackout=False, center_brightness=FLOOR)
            im.set_data(frame)
            title.set_text(f"Waiting for 'Start Show' -- events ready: {list(TRACK_LIBRARY.keys())}")
            tclock.set_text("")
            return im, title, tclock
        t = min(playback_time["t"], data["duration"] - 0.01)
        if _playback_paused.is_set():
            title.set_text(f"PAUSED -- {CURRENT['label']}")
            tclock.set_text(f"{int(t)//60}:{int(t)%60:02d} (paused)")
            return im, title, tclock  # frame frozen -- no recompute while paused
        i = frame_index(t, data)
        local_t = time.monotonic() - CURRENT["switch_t"]
        brightness, blackout, center_b = CURRENT["fn"](i, data, local_t)
        frame = compute_frame(base_arr, panels, center_box, brightness, blackout=blackout, center_brightness=center_b)
        im.set_data(frame)
        title.set_text(CURRENT["label"])
        tclock.set_text(f"{int(t)//60}:{int(t)%60:02d}")
        return im, title, tclock

    # Accelerated ~33 FPS refresh rate (30ms interval) with smooth precomputed rendering
    ani = animation.FuncAnimation(fig, update, interval=30, blit=False, cache_frame_data=False)
    plt.tight_layout()
    plt.show()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)