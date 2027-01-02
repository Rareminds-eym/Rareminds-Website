import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_COMPANY_SETTINGS,
  formatRegisteredAddressLine,
  hasRegisteredAddress,
  normalizeCompanySettings,
} from '../src/constants/companySettings.ts';

const saved = {
  office_address: '  Updated office  ',
  city: ' Mysuru ',
  state: ' Karnataka ',
  pincode: ' 570001 ',
  logo_url: ' https://example.com/company-logo.webp ',
  registered_address: '  12, MG Road  ',
  registered_city: ' Bengaluru ',
  registered_state: ' Karnataka ',
  registered_pincode: ' 560001 ',
};

test('empty settings use the approved address and bundled logo', () => {
  assert.deepEqual(normalizeCompanySettings(null), DEFAULT_COMPANY_SETTINGS);
  assert.deepEqual(normalizeCompanySettings({}), DEFAULT_COMPANY_SETTINGS);
});

test('valid dashboard values override defaults and are trimmed', () => {
  assert.deepEqual(normalizeCompanySettings(saved), {
    office_address: 'Updated office', city: 'Mysuru', state: 'Karnataka',
    pincode: '570001', logo_url: 'https://example.com/company-logo.webp',
    registered_address: '12, MG Road', registered_city: 'Bengaluru',
    registered_state: 'Karnataka', registered_pincode: '560001',
  });
});

test('an absent or unsafe logo preserves the saved address', () => {
  for (const logo_url of [null, '', 'javascript:alert(1)', 'data:image/svg+xml,test', '//example.com/logo', '/\\example.com/logo']) {
    const settings = normalizeCompanySettings({ ...saved, logo_url });
    assert.equal(settings.logo_url, DEFAULT_COMPANY_SETTINGS.logo_url);
    assert.equal(settings.office_address, 'Updated office');
    assert.equal(settings.city, 'Mysuru');
  }
});

test('incomplete addresses fall back together while keeping a valid custom logo', () => {
  for (const invalid of [{ pincode: '123' }, { city: '' }, { office_address: null }, { state: 7 }]) {
    const settings = normalizeCompanySettings({ ...saved, ...invalid });
    assert.equal(settings.office_address, DEFAULT_COMPANY_SETTINGS.office_address);
    assert.equal(settings.city, DEFAULT_COMPANY_SETTINGS.city);
    assert.equal(settings.pincode, DEFAULT_COMPANY_SETTINGS.pincode);
    assert.equal(settings.logo_url, 'https://example.com/company-logo.webp');
  }
});

test('same-origin logo paths are accepted', () => {
  assert.equal(normalizeCompanySettings({ ...saved, logo_url: '/custom-logo.webp' }).logo_url, '/custom-logo.webp');
});

test('normalization does not mutate defaults or dashboard data', () => {
  const original = structuredClone(saved);
  const settings = normalizeCompanySettings(null);
  settings.city = 'changed';
  normalizeCompanySettings(saved);
  assert.equal(DEFAULT_COMPANY_SETTINGS.city, 'Bengaluru');
  assert.deepEqual(saved, original);
});

const NOT_SET = { registered_address: '', registered_city: '', registered_state: '', registered_pincode: '' };
const registeredOf = (settings: Record<string, unknown>) => ({
  registered_address: settings.registered_address,
  registered_city: settings.registered_city,
  registered_state: settings.registered_state,
  registered_pincode: settings.registered_pincode,
});

test('an incomplete registered address is treated as not set, with no fallback', () => {
  for (const invalid of [
    { registered_address: null }, { registered_address: '   ' }, { registered_address: 42 },
    { registered_city: '' }, { registered_state: undefined }, { registered_pincode: '12345' },
    { registered_pincode: 'abcdef' },
  ]) {
    const settings = normalizeCompanySettings({ ...saved, ...invalid });
    assert.deepEqual(registeredOf(settings), NOT_SET);
    assert.equal(hasRegisteredAddress(settings), false);
  }
});

test('no saved settings means no registered address', () => {
  assert.equal(hasRegisteredAddress(normalizeCompanySettings(null)), false);
  assert.equal(hasRegisteredAddress(DEFAULT_COMPANY_SETTINGS), false);
});

test('a complete registered address is shown', () => {
  assert.equal(hasRegisteredAddress(normalizeCompanySettings(saved)), true);
});

test('the registered address and the current address are handled separately', () => {
  const brokenCurrent = normalizeCompanySettings({ ...saved, pincode: '123' });
  assert.equal(brokenCurrent.office_address, DEFAULT_COMPANY_SETTINGS.office_address);
  assert.equal(brokenCurrent.registered_address, '12, MG Road');
  assert.equal(brokenCurrent.registered_pincode, '560001');

  const brokenRegistered = normalizeCompanySettings({ ...saved, registered_pincode: '123' });
  assert.equal(brokenRegistered.office_address, 'Updated office');
  assert.equal(brokenRegistered.pincode, '570001');
  assert.deepEqual(registeredOf(brokenRegistered), NOT_SET);
});

test('the registered city line uses the current office format', () => {
  assert.equal(formatRegisteredAddressLine(normalizeCompanySettings(saved)), 'Bengaluru, Karnataka - 560001');
});
