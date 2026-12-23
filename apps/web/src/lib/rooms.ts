/** Online "rooms" (`En ligne`, `Distanciel`, `CEL`): not somewhere you can go and sit. */
export const isOnlineRoom = (name: string): boolean => /en ligne|distanciel|\bCEL\b/i.test(name)
