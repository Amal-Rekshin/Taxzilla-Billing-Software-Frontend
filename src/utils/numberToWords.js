export function numberToWordsInWestern(num) {
  if (num === null || num === undefined || isNaN(num)) return '';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertGroup(n) {
    let s = '';
    if (n >= 100) {
      s += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      s += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      s += ones[n] + ' ';
    }
    return s.trim();
  }

  const integerPart = Math.floor(Math.abs(num));
  const decimalPart = Math.round((Math.abs(num) - integerPart) * 100);

  if (integerPart === 0 && decimalPart === 0) return 'Zero Rupees only';

  let remaining = integerPart;
  const groups = [];
  const groupNames = ['', 'Thousand', 'Million', 'Billion'];
  let groupIdx = 0;

  while (remaining > 0 && groupIdx < groupNames.length) {
    const chunk = remaining % 1000;
    if (chunk > 0) {
      const chunkStr = convertGroup(chunk);
      const name = groupNames[groupIdx];
      groups.unshift(name ? `${chunkStr} ${name}` : chunkStr);
    }
    remaining = Math.floor(remaining / 1000);
    groupIdx++;
  }

  let words = groups.join(' ').trim() || 'Zero';
  let result = words + ' Rupees';
  if (decimalPart > 0) {
    result += ' and ' + convertGroup(decimalPart).trim() + ' Paise';
  }
  return result + ' only';
}

export function formatAmountInWords(num, system = 'Indian') {
  if (system === 'Western') {
    return numberToWordsInWestern(num);
  }
  return numberToWordsInINR(num);
}

export function numberToWordsInINR(num) {
  if (num === null || num === undefined || isNaN(num)) return '';
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty ', 'Thirty ', 'Forty ', 'Fifty ', 'Sixty ', 'Seventy ', 'Eighty ', 'Ninety '];

  function inWords(n) {
    if ((n = n.toString()).length > 9) return 'overflow';
    const n_array = ('000000000' + n).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n_array) return '';
    
    let str = '';
    str += n_array[1] != 0 ? (a[Number(n_array[1])] || b[n_array[1][0]] + a[n_array[1][1]]) + 'Crore ' : '';
    str += n_array[2] != 0 ? (a[Number(n_array[2])] || b[n_array[2][0]] + a[n_array[2][1]]) + 'Lakh ' : '';
    str += n_array[3] != 0 ? (a[Number(n_array[3])] || b[n_array[3][0]] + a[n_array[3][1]]) + 'Thousand ' : '';
    str += n_array[4] != 0 ? (a[Number(n_array[4])] || b[n_array[4][0]] + a[n_array[4][1]]) + 'Hundred ' : '';
    str += n_array[5] != 0 ? (str != '' ? 'and ' : '') + (a[Number(n_array[5])] || b[n_array[5][0]] + a[n_array[5][1]]) : '';
    return str;
  }

  const integerPart = Math.floor(Math.abs(num));
  const decimalPart = Math.round((Math.abs(num) - integerPart) * 100);

  let words = inWords(integerPart);
  if (!words) words = 'Zero ';

  let result = words.trim() + ' Rupees';
  if (decimalPart > 0) {
    result += ' and ' + inWords(decimalPart).trim() + ' Paise';
  }
  return result + ' only';
}
