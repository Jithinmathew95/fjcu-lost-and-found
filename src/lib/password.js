export const MIN_PASSWORD_LENGTH = 6

export function passwordsMatch(password, confirm) {
  return password.length > 0 && password === confirm
}

export function passwordLongEnough(password) {
  return password.length >= MIN_PASSWORD_LENGTH
}

export function passwordStrength(password) {
  if (!password) return ''
  if (password.length < MIN_PASSWORD_LENGTH) return 'weak'
  let kinds = 0
  if (/[a-z]/.test(password) || /[A-Z]/.test(password)) kinds += 1
  if (/[0-9]/.test(password)) kinds += 1
  if (/[^A-Za-z0-9]/.test(password)) kinds += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) kinds += 1
  if (password.length >= 10 && kinds >= 3) return 'strong'
  if (kinds >= 2 || password.length >= 10) return 'ok'
  return 'weak'
}
