export const MOCK_BACKEND_STATES = [
  { code: '01', name: 'Jammu & Kashmir', displayName: '01 - Jammu & Kashmir', type: 'UT' },
  { code: '02', name: 'Himachal Pradesh', displayName: '02 - Himachal Pradesh', type: 'STATE' },
  { code: '03', name: 'Punjab', displayName: '03 - Punjab', type: 'STATE' },
  { code: '04', name: 'Chandigarh', displayName: '04 - Chandigarh', type: 'UT' },
  { code: '05', name: 'Uttarakhand', displayName: '05 - Uttarakhand', type: 'STATE' },
  { code: '06', name: 'Haryana', displayName: '06 - Haryana', type: 'STATE' },
  { code: '07', name: 'Delhi', displayName: '07 - Delhi', type: 'UT' },
  { code: '08', name: 'Rajasthan', displayName: '08 - Rajasthan', type: 'STATE' },
  { code: '09', name: 'Uttar Pradesh', displayName: '09 - Uttar Pradesh', type: 'STATE' },
  { code: '10', name: 'Bihar', displayName: '10 - Bihar', type: 'STATE' },
  { code: '11', name: 'Sikkim', displayName: '11 - Sikkim', type: 'STATE' },
  { code: '12', name: 'Arunachal Pradesh', displayName: '12 - Arunachal Pradesh', type: 'STATE' },
  { code: '13', name: 'Nagaland', displayName: '13 - Nagaland', type: 'STATE' },
  { code: '14', name: 'Manipur', displayName: '14 - Manipur', type: 'STATE' },
  { code: '15', name: 'Mizoram', displayName: '15 - Mizoram', type: 'STATE' },
  { code: '16', name: 'Tripura', displayName: '16 - Tripura', type: 'STATE' },
  { code: '17', name: 'Meghalaya', displayName: '17 - Meghalaya', type: 'STATE' },
  { code: '18', name: 'Assam', displayName: '18 - Assam', type: 'STATE' },
  { code: '19', name: 'West Bengal', displayName: '19 - West Bengal', type: 'STATE' },
  { code: '20', name: 'Jharkhand', displayName: '20 - Jharkhand', type: 'STATE' },
  { code: '21', name: 'Odisha', displayName: '21 - Odisha', type: 'STATE' },
  { code: '22', name: 'Chhattisgarh', displayName: '22 - Chhattisgarh', type: 'STATE' },
  { code: '23', name: 'Madhya Pradesh', displayName: '23 - Madhya Pradesh', type: 'STATE' },
  { code: '24', name: 'Gujarat', displayName: '24 - Gujarat', type: 'STATE' },
  { code: '25', name: 'Daman & Diu', displayName: '25 - Daman & Diu', type: 'UT' },
  { code: '26', name: 'Dadra & Nagar Haveli & Daman & Diu', displayName: '26 - Dadra & Nagar Haveli & Daman & Diu', type: 'UT' },
  { code: '27', name: 'Maharashtra', displayName: '27 - Maharashtra', type: 'STATE' },
  { code: '29', name: 'Karnataka', displayName: '29 - Karnataka', type: 'STATE' },
  { code: '30', name: 'Goa', displayName: '30 - Goa', type: 'STATE' },
  { code: '31', name: 'Lakshadweep', displayName: '31 - Lakshadweep', type: 'UT' },
  { code: '32', name: 'Kerala', displayName: '32 - Kerala', type: 'STATE' },
  { code: '33', name: 'Tamil Nadu', displayName: '33 - Tamil Nadu', type: 'STATE' },
  { code: '34', name: 'Puducherry', displayName: '34 - Puducherry', type: 'UT' },
  { code: '35', name: 'Andaman & Nicobar Islands', displayName: '35 - Andaman & Nicobar Islands', type: 'UT' },
  { code: '36', name: 'Telangana', displayName: '36 - Telangana', type: 'STATE' },
  { code: '37', name: 'Andhra Pradesh', displayName: '37 - Andhra Pradesh', type: 'STATE' },
  { code: '38', name: 'Ladakh', displayName: '38 - Ladakh', type: 'UT' },
  { code: '97', name: 'Other Territory', displayName: '97 - Other Territory', type: 'UT' },
];

export function setupMockStatesFetch() {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const urlStr = String(url);
    if (urlStr.includes('/states')) {
      return {
        ok: true,
        status: 200,
        json: async () => MOCK_BACKEND_STATES,
      };
    }
    if (originalFetch) {
      return originalFetch(url, options);
    }
    return {
      ok: false,
      status: 404,
      json: async () => ({ error: 'Not found' }),
    };
  };
}
