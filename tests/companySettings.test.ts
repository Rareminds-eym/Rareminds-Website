import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_COMPANY_SETTINGS,
  normalizeCompanySettings,
} from '../src/constants/companySettings.ts';

const saved = {
  office_address: '  Updated office  ',
  city: ' Mysuru ',
  state: ' Karnataka ',
  pincode: ' 570001 ',
  logo_url: ' https://example.com/company-logo.webp ',
  registered_address: '  12, MG Road, Bengaluru 560001  ',
};

test('empty settings use the approved address and bundled logo', () => {
  assert.deepEqual(normalizeCompanySettings(null), DEFAULT_COMPANY_SETTINGS);
  assert.deepEqual(normalizeCompanySettings({}), DEFAULT_COMPANY_SETTINGS);
});

test('valid dashboard values override defaults and are trimmed', () => {
  assert.deepEqual(normalizeCompanySettings(saved), {
    office_address: 'Updated office', city: 'Mysuru', state: 'Karnataka',
    pincode: '570001', logo_url: 'https://example.com/company-logo.webp',
    registered_address: '12, MG Road, Bengaluru 560001',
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

test('a missing registered address uses the approved registered address', () => {
  for (const registered_address of [undefined, null, '', '   ', 42]) {
    const settings = normalizeCompanySettings({ ...saved, registered_address });
    assert.equal(settings.registered_address, DEFAULT_COMPANY_SETTINGS.registered_address);
  }
});

test('the registered address and the current address fall back separately', () => {
  const brokenCurrent = normalizeCompanySettings({ ...saved, pincode: '123' });
  assert.equal(brokenCurrent.office_address, DEFAULT_COMPANY_SETTINGS.office_address);
  assert.equal(brokenCurrent.registered_address, '12, MG Road, Bengaluru 560001');

  const missingRegistered = normalizeCompanySettings({ ...saved, registered_address: null });
  assert.equal(missingRegistered.office_address, 'Updated office');
  assert.equal(missingRegistered.registered_address, DEFAULT_COMPANY_SETTINGS.registered_address);
});
