// The interface starts in the language of the system (BACKLOG.md, B15), and the tests are written for a French
// system, whatever machine they run on: the "system" they see speaks French.
Object.defineProperty(globalThis, "navigator", { value: { language: "fr-FR", languages: ["fr-FR"] }, configurable: true });
