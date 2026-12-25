// Turns a visit total into what the caller says.
function scoreToWords(n) {
  if (n === 180) return 'One hundred and eighty!'
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
  if (n === 0) return 'zero'
  if (n < 20) return ones[n]
  if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return o ? `${tens[t]}-${ones[o]}` : tens[t] }
  const rem = n - 100
  if (rem === 0) return 'One hundred'
  if (rem < 20) return `One hundred and ${ones[rem]}`
  const t = Math.floor(rem / 10), o = rem % 10
  return `One hundred and ${o ? `${tens[t]}-${ones[o]}` : tens[t]}`
}

export function visitTotalToSpeech(total, { bust = false, legWon = false } = {}) {
  if (bust) return '<speak><prosody pitch="-2st" rate="slow">No score!</prosody></speak>'
  const words = scoreToWords(total)
  const cap = words.charAt(0).toUpperCase() + words.slice(1)
  if (legWon) {
    return total === 180
      ? `<speak><prosody rate="slow" pitch="+3st">Game <break time="300ms"/> shot!</prosody> <emphasis level="strong">${cap}!</emphasis></speak>`
      : `<speak><prosody rate="slow" pitch="+3st">Game <break time="300ms"/> shot!</prosody> <prosody pitch="+2st">${cap}!</prosody></speak>`
  }
  if (total === 180) return `<speak><prosody rate="fast" pitch="+3st">One hundred and eighty!</prosody></speak>`
  return `<speak><prosody pitch="+1st">${cap}.</prosody></speak>`
}
