export const MIN_PASSWORD_LENGTH = 6

export function passwordsMatch(password, confirm) {
  return password.length > 0 && password === confirm
}

export function passwordLongEnough(password) {
  return password.length >= MIN_PASSWORD_LENGTH
}
