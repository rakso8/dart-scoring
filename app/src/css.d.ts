import 'react';

declare module 'react' {
  interface CSSProperties {
    /** A player's colour. */
    '--c'?: string | undefined;
  }
}
