// The font libraries ship no types.
declare module 'fontverter' {
  const fontverter: {
    convert(input: Buffer, to: 'sfnt' | 'woff' | 'woff2' | 'truetype', from?: string): Promise<Buffer>;
    detectFormat(input: Buffer): string;
  };
  export default fontverter;
}

declare module 'subset-font' {
  export default function subsetFont(
    input: Buffer,
    text: string,
    options?: { targetFormat?: 'sfnt' | 'woff' | 'woff2' | 'truetype'; preserveNameIds?: number[] },
  ): Promise<Buffer>;
}
