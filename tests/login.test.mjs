import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginFlash, newPasswordCode, resetCode, signInCode, signUpCode } from '../src/lib/login.ts';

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

test('pedido de senha responde igual com conta ou sem conta', () => {
  for (const code of [undefined, 'over_email_send_rate_limit', 'user_not_found', 'qualquer']) assert.equal(resetCode(code), 'ok=enviado');
  assert.equal(resetCode('over_request_rate_limit'), 'erro=limite');
  assert.match(loginFlash('enviado', undefined).text, /Se existir uma conta/);
});

test('códigos da senha nova têm texto', () => {
  for (const code of ['weak_password', 'same_password', 'outro']) assert.equal(loginFlash(undefined, newPasswordCode(code)).kind, 'error');
  assert.equal(loginFlash(undefined, 'link-senha').kind, 'error');
});
