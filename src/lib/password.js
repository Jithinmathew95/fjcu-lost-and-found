export function passwordsMatch(password, confirm) {
  return password.length > 0 && password === confirm
}
