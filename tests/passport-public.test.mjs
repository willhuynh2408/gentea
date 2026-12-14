import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createClient } from '@libsql/client';
import QRCode from 'qrcode';
import { renderToStaticMarkup } from 'react-dom/server';
import { componentLoader } from './helpers/public-offline-harness.mjs';

const canonicalOrigin = 'https://passport.example.test';
const draft = {
  include_regions: false,
  include_journey: true,
  story_title: 'Hồ sơ câu chuyện thử nghiệm',
  story: 'Nội dung <script> dùng để thử hiển thị văn bản.',
  consent_ref: 'INTERNAL-CONSENT',
  tea_type: 'Trà xanh',
  brand_name: 'Thương hiệu kiểm thử',
  brand_website: 'https://brand.example.test/tra',
};

async function fixture(t) {
  const client = createClient({ url: 'file::memory:', intMode: 'number' });
  t.after(() => client.close());
  for (const file of readdirSync('drizzle').filter(name => name.endsWith('.sql')).sort()) {
    await client.executeMultiple(readFileSync('drizzle/' + file, 'utf8'));
  }
  await client.executeMultiple(`
    INSERT INTO organizations(id,name,is_demo) VALUES ('org','Internal organization',0);
    INSERT INTO users(id,organization_id,name,role) VALUES
      ('editor','org','Editor','OPERATOR'), ('reviewer','org','Reviewer','OPERATOR');
    INSERT INTO assurance_orders(id,organization_id,code,brand,created_by) VALUES
      ('order','org','ORDER-SECRET','Internal customer','editor');
    INSERT INTO assurance_specs(order_id,version,required_grams,criteria,created_by) VALUES
      ('order',1,1000,'[]','editor');
    INSERT INTO assurance_allocations(id,organization_id,order_id,spec_version,status,created_by) VALUES
      ('run','org','order',1,'ISSUED','editor');
    INSERT INTO assurance_runs(id,organization_id,finished_code,current_version) VALUES ('run','org','INTERNAL-FINISHED',1);
    INSERT INTO assurance_run_versions(run_id,version,status,product_name,produced_on,finished_grams,reason,created_by) VALUES
      ('run',1,'CONFIRMED','Trà kiểm thử','2026-12-13',950,'Internal production note','editor');
  `);
  const env = { TURSO_DATABASE_URL: 'libsql://local-fixture.test', TURSO_AUTH_TOKEN: 'fixture-token', GIU_PUBLIC_ORIGIN: canonicalOrigin };
  const { load } = componentLoader({
    globals: { process: { env } },
    stubs: {
      '@libsql/client/http': { createClient: () => client },
      'next/navigation': {
        notFound() { throw new Error('PASSPORT_NOT_FOUND'); },
        redirect(path) { throw new Error('REDIRECT:' + path); },
      },
    },
  });
  const { createLibsqlDatabase } = load('lib/libsql-database.ts');
  return {
    db: createLibsqlDatabase(client), env, load,
    service: load('lib/assurance-passport.ts'),
    editor: { id: 'editor', organization_id: 'org', role: 'OPERATOR', permissions: [] },
    reviewer: { id: 'reviewer', organization_id: 'org', role: 'OPERATOR', permissions: ['BRAND'] },
  };
}

test('public landing and Passport lookup keep separate destinations and actionable fallback', async () => {
  const { load } = componentLoader({
    stubs: { 'next/navigation': { redirect(path) { throw new Error('REDIRECT:' + path); } } },
  });
  const { default: Landing } = load('app/page.tsx');
  const markup = renderToStaticMarkup(Landing());
  assert.match(markup, /Đúng lô trà, đúng đơn hàng, có bằng chứng/);
  for (const id of ['giai-phap', 'quy-trinh', 'gia-tri']) {
    assert.match(markup, new RegExp('href="#' + id + '"'));
    assert.match(markup, new RegExp('id="' + id + '"'));
  }
  assert.match(markup, /href="\/business"[^>]*>Vào GIỮ LÔ Business/);
  assert.match(markup, /href="\/login"[^>]*>Đăng nhập Business/);
  assert.match(markup, /aria-expanded="false"/);
  assert.match(markup, /Câu hỏi thường gặp/);

  const { default: Lookup } = load('app/passport/page.tsx');
  const invalid = renderToStaticMarkup(await Lookup({ searchParams: Promise.resolve({ code: 'bad-code' }) }));
  assert.match(invalid, /aria-describedby="passport-error passport-help"/);
  assert.match(invalid, /Mã hộ chiếu không hợp lệ/);
  await assert.rejects(Lookup({ searchParams: Promise.resolve({ code: 'A'.repeat(32) }) }), /REDIRECT:\/passport\/a{32}/);
});

test('Passport publication renders only explicitly approved fields and canonical share/QR addresses', async t => {
  const { db, env, load, service, editor, reviewer } = await fixture(t);
  await assert.rejects(service.draftPassport(db, editor, '', { ...draft, run_id: 'run', brand_website: 'javascript:alert(1)' }), { status: 400 });
  const record = await service.draftPassport(db, editor, '', { ...draft, run_id: 'run' });
  const code = record.public_id;
  const path = '/passport/' + code;
  const params = Promise.resolve({ publicId: code });
  const { default: Page, generateMetadata } = load('app/passport/[publicId]/page.tsx');
  const action = (name) => db.atomic(tx => service.changePassport(tx, reviewer, record.id, name, { version: 1, reason: 'Internal revocation reason' }));
  await assert.rejects(Page({ params }), /PASSPORT_NOT_FOUND/);
  assert.doesNotMatch(JSON.stringify(await generateMetadata({ params })), /Trà kiểm thử|Thương hiệu kiểm thử/);
  await action('submit');
  await action('approve');
  await action('publish');

  const snapshot = JSON.stringify(await service.publishedPassport(db, code));
  assert.match(snapshot, /"teaType":"Trà xanh"/);
  assert.match(snapshot, /https:\/\/brand\.example\.test\/tra/);
  assert.doesNotMatch(snapshot, /finishedLot|INTERNAL-FINISHED|INTERNAL-CONSENT|Internal customer|ORDER-SECRET/);
  const html = renderToStaticMarkup(await Page({ params }));
  assert.match(html, /Thông tin đã được duyệt công bố/);
  assert.match(html, /Về thông tin trên hộ chiếu/);
  assert.match(html, /Sao chép liên kết/);
  assert.match(html, /&lt;script&gt;/);
  assert.ok(html.includes(code));
  const metadata = await generateMetadata({ params });
  assert.match(metadata.title, /Trà kiểm thử/);
  assert.equal(metadata.robots.index, false);

  const request = new Request('https://preview.example.test/api' + path + '/qr');
  const parts = ['passport', code, 'qr'];
  const qr = await service.publicPassportApi(db, request, parts, false);
  assert.match(qr.headers.get('cache-control'), /no-store/);
  assert.equal(await qr.text(), await QRCode.toString(canonicalOrigin + path, { type: 'svg', width: 320, margin: 4 }));
  env.GIU_PUBLIC_ORIGIN = 'http://passport.example.test';
  await assert.rejects(service.publicPassportApi(db, request, parts, false), { status: 503 });
  await action('revoke');
  await assert.rejects(Page({ params }), /PASSPORT_NOT_FOUND/);
  assert.doesNotMatch(JSON.stringify(await generateMetadata({ params })), /Trà kiểm thử|Thương hiệu kiểm thử/);
  assert.equal(await service.publishedPassport(db, code), null);
});

test('reviewer can return only the in-review version while the published version stays live', async t => {
  const { db, service, editor, reviewer } = await fixture(t);
  const record = await service.draftPassport(db, editor, '', { ...draft, run_id: 'run', include_finished_lot: true });
  const action = (actor, name, version, reason) => db.atomic(tx => service.changePassport(tx, actor, record.id, name, { version, reason }));
  await action(editor, 'submit', 1);
  await action(reviewer, 'approve', 1);
  await action(reviewer, 'publish', 1);
  const published = JSON.stringify(await service.publishedPassport(db, record.public_id));
  assert.match(published, /INTERNAL-FINISHED/);

  await service.draftPassport(db, editor, record.id, { ...draft, expected_version: 1, brand_name: 'Revised public brand', include_finished_lot: false });
  await action(editor, 'submit', 2);
  await assert.rejects(action(editor, 'return', 2, 'Private reason'), { status: 403 });
  await assert.rejects(action(reviewer, 'return', 1, 'Private reason'), { status: 409 });
  await assert.rejects(action(reviewer, 'return', 2, ''), { status: 400 });
  await action(reviewer, 'return', 2, 'Private reason');
  const detail = await service.passportDetail(db, reviewer, record.id);
  assert.equal(detail.publicUrl, canonicalOrigin + '/passport/' + record.public_id);
  assert.equal(detail.versions[0].returned_reason, 'Private reason');
  assert.equal(detail.versions[0].status, 'DRAFT');
  assert.equal(detail.versions[1].status, 'APPROVED');
  assert.equal(detail.passport.published_version, 1);
  assert.equal(JSON.stringify(await service.publishedPassport(db, record.public_id)), published);
  await assert.rejects(action(editor, 'submit', 2), { status: 409 });

  await service.draftPassport(db, editor, record.id, { ...draft, expected_version: 2, include_finished_lot: false });
  await action(editor, 'submit', 3);
  const list = await service.listPassports(db, editor);
  assert.equal(list.passports[0].latest.status, 'IN_REVIEW');
  assert.ok(list.passports[0].latest.created_at);
  await action(reviewer, 'approve', 3);
  await action(reviewer, 'publish', 3);
  assert.doesNotMatch(JSON.stringify(await service.publishedPassport(db, record.public_id)), /INTERNAL-FINISHED|Private reason/);
});
