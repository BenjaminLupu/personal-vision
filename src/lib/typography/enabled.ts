// Whether the typing rules of French typography are on: the option of the project (on by default), and a text in French.
import { doc } from "$lib/stores/document.svelte";

export const frenchSpacingOn = (): boolean => doc.language === "fr" && doc.frenchTypography;
