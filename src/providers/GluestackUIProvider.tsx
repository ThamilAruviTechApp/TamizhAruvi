import { GluestackUIProvider, createConfig } from '@gluestack-ui/themed';
import React from 'react';

const config = createConfig({
  tokens: {
    colors: {
      primary: '#0891B2',
    },
  },
  aliases: {
    bg: 'backgroundColor',
    rounded: 'borderRadius',
  },
  globalStyle: {
    variants: {},
  },
  plugins: [],
});

export function GluestackProvider({ children }: { children: React.ReactNode }) {
  return (
    <GluestackUIProvider config={config}>
      {children}
    </GluestackUIProvider>
  );
}