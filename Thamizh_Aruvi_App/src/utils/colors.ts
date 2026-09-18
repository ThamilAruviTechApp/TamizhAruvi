/**
 * Luminous Cultural Tech color palette for TamizhAruvi Control Center
 * Clean, high-contrast, structured light surfaces with royal cultural accents
 */
export const Colors = {
  // Primary brand colors - Royal Indigo
  primary: '#4f46e5',        // Royal Indigo - Primary brand color
  primaryDark: '#3525cd',    // Deep Indigo for active / pressed states
  primaryLight: '#818cf8',   // Light Indigo highlight
  primaryContainer: '#4f46e5',
  
  // Secondary colors - Ceremonial Amber
  secondary: '#d97706',      // Ceremonial Amber
  secondaryLight: '#f59e0b', // Amber glow
  
  // Accent colors
  accent: '#f59e0b',         // Amber-500
  accentLight: '#fbbf24',    // Amber-400
  
  // Royal & Neon palette
  royalGold: '#d97706',
  royalGlow: '#f59e0b',
  neonCyan: '#0284c7',
  neonViolet: '#7c3aed',
  neonEmerald: '#059669',
  neonRose: '#e11d48',
  
  // Background & Surfaces - Warm Alabaster & Light Pearl Containers
  background: '#f8fafc',     // Main background
  surface: '#ffffff',        // Crisp white card surface
  surfaceSecondary: '#f1f5f9', // Pearl secondary container
  surfaceContainer: '#eaedff', // Light indigo container
  surfaceLow: '#f2f3ff',     // Subtle low surface
  
  // Basic colors
  white: '#ffffff',
  black: '#0f172a',
  gray: '#64748b',
  
  // Text colors - Deep Indigo-Slate
  text: '#0f172a',           // Deep Slate - Primary text
  textSecondary: '#64748b',  // Slate-500 - Secondary text
  textTertiary: '#94a3b8',   // Slate-400 - Tertiary text
  textInverse: '#ffffff',    // White text on dark/colored backgrounds
  
  // Border and divider colors
  border: '#e2e8f0',         // Clean subtle border
  borderSecondary: '#cbd5e1', // Defined border
  
  // Status colors
  success: '#059669',        // Emerald-600
  warning: '#d97706',        // Amber-600
  error: '#e11d48',          // Rose-600
  danger: '#e11d48',         // Rose-600 (alias for error)
  info: '#0284c7',           // Sky-600
  
  // Device state colors
  deviceOn: '#059669',       // Emerald - active
  deviceOff: '#64748b',      // Slate - inactive
  devicePending: '#d97706',  // Amber - pending
  
  // MQTT connection status
  connected: '#059669',      // Emerald Online
  disconnected: '#e11d48',   // Rose Disconnected
  connecting: '#d97706',     // Amber Connecting
  
  // Shadow color
  shadow: '#0f172a',
  
  // Overlay colors
  overlay: 'rgba(15, 23, 42, 0.4)',
  overlayLight: 'rgba(15, 23, 42, 0.1)',
  
  // Glassmorphism effects
  glass: 'rgba(255, 255, 255, 0.92)',
  glassBorder: '#e2e8f0',
} as const;

export type ColorKey = keyof typeof Colors;