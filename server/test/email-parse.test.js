import { describe, it, expect } from 'vitest';
import { parseEmailAlert } from '@server/lib/email-parse.js';

const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const multipart = ({ subject, plain, html }) => [
  'From: FamPay <alerts@fampay.in>',
  `Subject: ${subject}`,
  'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary="BOUND123"',
  '',
  '--BOUND123',
  'Content-Type: text/plain; charset=UTF-8',
  'Content-Transfer-Encoding: base64',
  '',
  b64(plain),
  '--BOUND123',
  'Content-Type: text/html; charset=UTF-8',
  'Content-Transfer-Encoding: base64',
  '',
  b64(html),
  '--BOUND123--',
  '',
].join('\r\n');

describe('parseEmailAlert', () => {
  it('reads the subject and the plain text part of a multipart email', () => {
    const alert = parseEmailAlert(multipart({
      subject: '=?UTF-8?B?UGF5bWVudCByZWNlaXZlZA==?=',
      plain: 'Payment of ₹249.50 received for ord_9f8e7d6c.',
      html: '<html><body><p>ignored</p></body></html>',
    }));
    expect(alert.subject).toBe('Payment received');
    expect(alert.text).toContain('ord_9f8e7d6c');
    expect(alert.text).toContain('₹249.50');
    expect(alert.text).not.toContain('ignored');
  });
  it('falls back to the HTML part and drops the tags', () => {
    const alert = parseEmailAlert(multipart({
      subject: 'Payment received',
      plain: '',
      html: '<html><body><p>Rs. 1,250.00 received for ord_abc123</p></body></html>',
    }));
    expect(alert.text).toContain('ord_abc123');
    expect(alert.text).toContain('Rs. 1,250.00');
    expect(alert.text).not.toContain('<p>');
  });
  it('decodes a quoted-printable single part email', () => {
    const alert = parseEmailAlert([
      'From: FamPay <alerts@fampay.in>',
      'Subject: =?UTF-8?Q?Payment=5Freceived?=',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Amount INR 99 for ord_qptest=0A=20=28done=29',
    ].join('\r\n'));
    expect(alert.subject).toBe('Payment_received');
    expect(alert.text).toContain('ord_qptest');
    expect(alert.text).toContain('(done)');
  });
  it('returns empty text for a message with no body', () => {
    expect(parseEmailAlert('Subject: nothing\n\n').text).toBe('nothing');
    expect(parseEmailAlert('').text).toBe('');
  });
});
