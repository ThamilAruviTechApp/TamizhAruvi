# 📱 Thamizh Aruvi — Android APK Build Guide

This guide explains how to generate a new standalone **Android APK** whenever you add new features, update UI, or modify controllers.

---

## ⚡ Quick 1-Minute Cheat Sheet

Whenever you finish making updates to your code and want a fresh APK:

```powershell
# 1. Navigate into the app folder
cd c:\Users\User\Desktop\TLA_APP\TamizhAruvi\Thamizh_Aruvi_App

# 2. (Optional) Check for TypeScript errors
npx tsc --noEmit

# 3. Build the new APK
eas build -p android --profile preview
```

When the build finishes, scan the **QR code** on your terminal using your phone camera, or click the download link to download the `.apk` file!

---

## 🛠️ Step-by-Step Instructions

### Step 1: Open PowerShell and Navigate to App Folder
> ⚠️ **IMPORTANT:** Always run build commands from inside `Thamizh_Aruvi_App`, **NOT** the outer parent folder!

```powershell
cd c:\Users\User\Desktop\TLA_APP\TamizhAruvi\Thamizh_Aruvi_App
```

---

### Step 2: (Recommended) Bump the App Version
When updating an existing installed APK on phones, updating the version number ensures Android recognizes it as a new update.

Open [`Thamizh_Aruvi_App/app.json`](./Thamizh_Aruvi_App/app.json) and change:
```json
"version": "1.0.1"   // (or 1.0.2, 1.1.0, etc.)
```

---

### Step 3: Verify TypeScript Code (Avoid Build Failures)
Before uploading to the build server, test your code quickly:
```powershell
npx tsc --noEmit
```
If this command outputs nothing and exits with `0`, your code is clean and ready to build!

---

### Step 4: Start the Cloud APK Build
Run:
```powershell
eas build -p android --profile preview
```

#### What happens during the build:
1. **Keystore Prompt (First time only)**:
   - If prompted: `Generate a new Android Keystore? (Y/n)`
   - Press **Enter** (Yes). EAS will securely save the signing key on your Expo account.
2. **Uploading & Cloud Compilation**:
   - EAS packages your code and uploads it to Expo's high-speed cloud build servers.
   - Build duration: **~5 to 8 minutes**.
3. **Completion**:
   - A **QR Code** will be displayed in PowerShell. Scan it with your Android phone camera to download and install the APK directly.
   - A **Download Link** (e.g., `https://expo.dev/artifacts/eas/...apk`) is also provided.

---

## 🔐 How Firebase Secrets are Handled
Your Firebase credentials are already configured in [`Thamizh_Aruvi_App/eas.json`](./Thamizh_Aruvi_App/eas.json) under the `preview` profile:

```json
"preview": {
  "distribution": "internal",
  "android": {
    "buildType": "apk"
  },
  "env": {
    "EXPO_PUBLIC_FIREBASE_API_KEY": "AIzaSy...",
    "EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN": "tamizharuvi-2026.firebaseapp.com",
    ...
  }
}
```

If you ever change your Firebase project or API keys in the future:
1. Update `.env`.
2. Update the `env` block under `preview` in `eas.json`.
3. Run `eas build -p android --profile preview`.

---

## 📋 Useful EAS Build Commands

| Command | What it does |
| :--- | :--- |
| `eas build -p android --profile preview` | Starts building a new installable `.apk` |
| `eas build:list` | Lists all past builds with download links |
| `eas whoami` | Shows the currently logged in Expo account |
| `eas logout` / `eas login` | Switch or re-authenticate Expo account |

---

## ⚠️ Troubleshooting Tips

1. **PowerShell `&&` Error**:
   - In standard Windows PowerShell, `&&` is not supported. Run each command on a **separate line**, or separate them with a semicolon (`;`):
     ```powershell
     cd Thamizh_Aruvi_App ; eas build -p android --profile preview
     ```

2. **Phone Blocks Installation**:
   - Since this is an internal distribution APK (not from the Google Play Store), Android may show:
     > *"Blocked by Play Protect" / "Unknown app"*
   - Tap **"More details"** → **"Install anyway"**.
