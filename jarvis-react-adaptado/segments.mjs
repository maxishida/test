// The original signed polling notebook closes on input longer than 500 characters.
export function segments(text) {
  const result = []
  while (text.length > 500) {
    const head = text.slice(0,500)
    let i = Math.max(...['. ', '! ', '? ', '\n'].map(s => head.lastIndexOf(s))) + 1
    if (i < 200) i = head.lastIndexOf(' ')
    if (i < 1) i = /[\uD800-\uDBFF]$/.test(head) ? 499 : 500
    result.push(text.slice(0,i).trim())
    text = text.slice(i).trimStart()
  }
  if (text) result.push(text)
  return result
}
