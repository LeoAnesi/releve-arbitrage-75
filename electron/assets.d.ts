declare module '*.xlsx' {
  const contenu: Uint8Array;
  export default contenu;
}
declare module '*.jpg' {
  const dataUrl: string;
  export default dataUrl;
}
