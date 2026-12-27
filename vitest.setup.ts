// A git hook tells its git which repository it is about: these tests would then
// commit there, instead of in their own.
for (const name of Object.keys(process.env)) {
  if (name.startsWith("GIT_")) Reflect.deleteProperty(process.env, name);
}
