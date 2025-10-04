/**
 * Modern color palette for TamizhAruvi Control Center
 * Based on Material Design 3 and modern UI principles
 */
export const Colors = {
  // Primary brand colors - Modern blue/purple gradient
  primary: '#6366F1',        // Indigo-500 - Primary brand color
  primaryDark: '#4F46E5',    // Indigo-600 - Darker shade for pressed states
  primaryLight: '#818CF8',   // Indigo-400 - Light shade for highlights
  
  // Secondary colors
  secondary: '#10B981',      // Emerald-500 - Success/active states
  secondaryLight: '#34D399', // Emerald-400
  
  // Accent colors
  accent: '#F59E0B',         // Amber-500 - Interactive elements
  accentLight: '#FCD34D',    // Amber-300
  
  // Background colors - Modern neutral grays
  background: '#FAFAFA',     // Gray-50 - Main background
  surface: '#FFFFFF',        // White - Card/surface background
  surfaceSecondary: '#F5F5F5', // Gray-100 - Secondary surfaces
  
  // Basic colors
  white: '#FFFFFF',
  black: '#000000',
  gray: '#6B7280', // Added gray
  
  // Text colors
  text: '#111827',           // Gray-900 - Primary text
  textSecondary: '#6B7280',  // Gray-500 - Secondary text
  textTertiary: '#9CA3AF',   // Gray-400 - Tertiary text
  textInverse: '#FFFFFF',    // White text on dark backgrounds
  
  // Border and divider colors
  border: '#E5E7EB',         // Gray-200 - Subtle borders
  borderSecondary: '#D1D5DB', // Gray-300 - More prominent borders
  
  // Status colors - Modern semantic colors
  success: '#10B981',        // Emerald-500
  warning: '#F59E0B',        // Amber-500
  error: '#EF4444',          // Red-500
  danger: '#EF4444',         // Red-500 (alias for error)
  info: '#3B82F6',           // Blue-500
  
  // Device state colors
  deviceOn: '#10B981',       // Emerald-500 - Device active
  deviceOff: '#6B7280',      // Gray-500 - Device inactive
  devicePending: '#F59E0B',  // Amber-500 - Device loading
  
  // MQTT connection status
  connected: '#10B981',      // Emerald-500
  disconnected: '#EF4444',   // Red-500
  connecting: '#F59E0B',     // Amber-500
  
  // Shadow color
  shadow: '#000000',
  
  // Overlay colors
  overlay: 'rgba(0, 0, 0, 0.5)',
  overlayLight: 'rgba(0, 0, 0, 0.2)',
  
  // Glassmorphism effects
  glass: 'rgba(255, 255, 255, 0.25)',
  glassBorder: 'rgba(255, 255, 255, 0.18)',
} as const;

export type ColorKey = keyof typeof Colors;