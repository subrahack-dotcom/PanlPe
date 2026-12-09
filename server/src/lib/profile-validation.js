export function normalizePhone(input) {
 const cleaned=String(input ?? '').replace(/[\s()-]/g,'');
 if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
 if (/^91[6-9]\d{9}$/.test(cleaned)) return `+${cleaned}`;
 if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
 throw new Error('Enter a valid phone number, including country code for numbers outside India.');
}
export function validateProfile(input) {
 const full_name=String(input?.full_name ?? '').trim();
 if(!full_name || full_name.length>100) throw new Error('Enter your full name (up to 100 characters).');
 const phone_number=normalizePhone(input?.phone_number);
 const fields={};
 for(const [key,limit] of [['pin_code',6],['state',100],['district',100],['full_address',500]]) {
  if(input?.[key]===undefined) continue;
  const value=String(input[key]).trim();
  if(value.length>limit) throw new Error(`${key.replaceAll('_',' ')} is too long.`);
  if(key==='pin_code' && value && !/^[1-9]\d{5}$/.test(value)) throw new Error('Enter a valid 6-digit PIN code.');
  fields[key]=value;
 }
 return {full_name,phone_number,...fields};
}
