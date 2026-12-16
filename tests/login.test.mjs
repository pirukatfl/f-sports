import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginFlash, signInCode, signUpCode } from '../src/lib/login.ts';

test('e-mail de confirmação enviado é sucesso, não erro', () => {
  assert.equal(loginFlash('confirme-email', undefined).kind, 'success');
});

test('erro vence ok; só códigos conhecidos viram texto', () => {
  assert.equal(loginFlash('confirme-email', 'credenciais').kind, 'error');
  for (const bad of ['nada', '__proto__', ['credenciais'], 'Email ou senha inválidos']) assert.equal(loginFlash(undefined, bad), null);
  assert.equal(loginFlash(undefined, undefined), null);
});

test('códigos do Supabase', () => {
  assert.equal(signInCode('email_not_confirmed'), 'confirmar');
  assert.equal(signInCode('over_request_rate_limit'), 'limite');
  assert.equal(signInCode('invalid_credentials'), 'credenciais');
  assert.equal(signUpCode('user_already_exists'), 'existe');
  assert.equal(signUpCode('weak_password'), 'senha');
  assert.equal(signUpCode('email_address_invalid'), 'email');
  assert.equal(signUpCode('over_email_send_rate_limit'), 'limite');
  assert.equal(signUpCode('over_request_rate_limit'), 'limite');
  assert.equal(signUpCode(undefined), 'cadastro');
});
