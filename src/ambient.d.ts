// The catalogs of the interface are read as text (see lib/i18n).
declare module "*.po?raw" {
  const content: string;
  export default content;
}
