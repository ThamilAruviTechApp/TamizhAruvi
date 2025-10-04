import { Colors } from './colors';
import { Fonts } from './fonts';

/**
 * Modern design system for TamizhAruvi Control Center
 * Following contemporary UI/UX principles
 */
export const Theme = {
  colors: Colors,
  fonts: Fonts,
  
  // Modern spacing scale (based on 4px grid)
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    '2xl': 48,
    '3xl': 64,
    '4xl': 80,
  },
  
  // Modern border radius system
  borderRadius: {
    none: 0,
    sm: 6,
    md: 12,
    lg: 16,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    full: 9999,
    circle: 50,
  },
  
  // Enhanced shadow system
  shadows: {
    none: {
      shadowColor: 'transparent',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0,
      elevation: 0,
    },
    sm: {
      shadowColor: Colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    md: {
      shadowColor: Colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    lg: {
      shadowColor: Colors.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.15,
      shadowRadius: 16,
      elevation: 8,
    },
    xl: {
      shadowColor: Colors.shadow,
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.2,
      shadowRadius: 24,
      elevation: 12,
    },
    '2xl': {
      shadowColor: Colors.shadow,
      shadowOffset: { width: 0, height: 24 },
      shadowOpacity: 0.25,
      shadowRadius: 32,
      elevation: 16,
    },
  },
  
  // Animation system
  animations: {
    fast: 150,
    normal: 250,
    slow: 350,
    slower: 500,
  },
  
  // Modern touch targets
  touchTarget: {
    min: 44,
    comfortable: 48,
    large: 56,
  },
  
  // Responsive breakpoints
  breakpoints: {
    sm: 480,
    md: 768,
    lg: 1024,
    xl: 1280,
  },
  
  // Modern button variants
  button: {
    primary: {
      backgroundColor: Colors.primary,
      color: Colors.textInverse,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 24,
    },
    secondary: {
      backgroundColor: Colors.surfaceSecondary,
      color: Colors.text,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 24,
    },
    outline: {
      backgroundColor: 'transparent',
      color: Colors.primary,
      borderColor: Colors.primary,
      borderWidth: 1.5,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 24,
    },
  },
  
  // Card variants
  card: {
    elevated: {
      backgroundColor: Colors.surface,
      borderRadius: 16,
      padding: 20,
      ...{
        shadowColor: Colors.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
      },
    },
    outlined: {
      backgroundColor: Colors.surface,
      borderColor: Colors.border,
      borderWidth: 1,
      borderRadius: 16,
      padding: 20,
    },
  },
} as const;

export type ThemeType = typeof Theme;