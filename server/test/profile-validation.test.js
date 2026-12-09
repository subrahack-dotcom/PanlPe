import { describe,it,expect } from 'vitest';
import { normalizePhone,validateProfile } from '@server/lib/profile-validation.js';
describe('Required registration phone',()=>{
 it('rejects registration without a phone number',()=>{expect(()=>validateProfile({full_name:'Merchant',phone_number:''})).toThrow('valid phone number');});
 it('normalizes Indian phone numbers with country code',()=>{expect(normalizePhone('9876543210')).toBe('+919876543210');});
 it('rejects invalid numbers',()=>{expect(()=>normalizePhone('123')).toThrow('valid phone number');});
 it('preserves international numbers',()=>{expect(normalizePhone('+44 7700 900123')).toBe('+447700900123');});
 it('requires a text profile name',()=>{expect(()=>validateProfile({full_name:' ',phone_number:'9876543210'})).toThrow('full name');});
});
