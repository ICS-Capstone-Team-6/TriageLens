// Facilities whose services, hours and beds were invented for testing carry "TEST" or "FAKE" at the
// start of the name. Some have the real name and position of a hospital, so every place that shows
// their details must also say the details are made up (H16, TRD 12.5).
export const isMadeUp = (name: string) => /^(TEST|FAKE) /.test(name);
