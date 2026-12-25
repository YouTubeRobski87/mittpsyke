// Historisk markör för den borttagna guidade incheckningens AI-reflektion
// (renodling 2027 fas 2). Incheckningen och dess AI-anrop är borta, men
// dagboksinlägg som användaren sparade med reflektionen finns kvar. Rubriken
// måste därför fortsätta kännas igen, så att period-summary kan skilja
// AI-texten från användarens egna ord och aldrig behandla den som hens.

/** Rubriken AI-reflektionen sparades under, så den aldrig blandas ihop med egna ord. */
export const CHECKIN_REFLECTION_HEADING = 'MittPsyke-reflektion:';
