// Mensagens do login: a URL só carrega códigos fixos; o texto mora aqui.
import type { FlashMessage } from './toast';

const ERRORS = new Map<string, FlashMessage>([
  ['credenciais', { kind: 'error', text: 'E-mail ou senha inválidos.' }],
  ['confirmar', { kind: 'warning', text: 'Confirme seu e-mail antes de entrar. O link de confirmação está na sua caixa de entrada.' }],
  ['existe', { kind: 'error', text: 'Já existe uma conta com esse e-mail. Entre com sua senha ou com Google.' }],
  ['senha', { kind: 'error', text: 'Senha fraca. Use pelo menos 6 caracteres.' }],
  ['email', { kind: 'error', text: 'E-mail inválido. Confira e tente de novo.' }],
  ['limite', { kind: 'warning', text: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.' }],
  ['cadastro', { kind: 'error', text: 'Não foi possível criar a conta. Tente de novo.' }],
  ['google', { kind: 'error', text: 'Não foi possível entrar com Google. Tente de novo.' }],
  ['link', { kind: 'error', text: 'Não foi possível entrar por esse link. Ele pode ter expirado: entre de novo.' }],
  ['link-senha', { kind: 'error', text: 'Esse link não vale mais. Peça um novo aqui.' }],
  ['trocar', { kind: 'error', text: 'Não foi possível salvar a senha. Tente de novo.' }],
  ['igual', { kind: 'error', text: 'Essa já é a sua senha. Escolha outra.' }],
]);
const OKS = new Map<string, FlashMessage>([
  ['confirme-email', { kind: 'success', text: 'Conta criada! Enviamos um link de confirmação para o seu e-mail. Abra o link para entrar.' }],
  ['enviado', { kind: 'success', text: 'Se existir uma conta com esse e-mail, o link chega em alguns minutos. Não chegou? Veja o spam ou tente mais tarde.' }],
  ['trocada', { kind: 'success', text: 'Senha trocada. É ela que vale a partir de agora.' }],
]);

export function loginFlash(ok: unknown, erro: unknown): FlashMessage | null {
  if (erro !== undefined) return typeof erro === 'string' ? ERRORS.get(erro) ?? null : null;
  return typeof ok === 'string' ? OKS.get(ok) ?? null : null;
}

export const signInCode = (code: string | undefined): string =>
  code === 'email_not_confirmed' ? 'confirmar' : code === 'over_request_rate_limit' ? 'limite' : 'credenciais';

const SIGN_UP = new Map([
  ['user_already_exists', 'existe'],
  ['weak_password', 'senha'],
  ['email_address_invalid', 'email'],
  ['over_email_send_rate_limit', 'limite'],
  ['over_request_rate_limit', 'limite'],
]);
export const signUpCode = (code: string | undefined): string => SIGN_UP.get(code ?? '') ?? 'cadastro';

/**
 * Pedido de senha: a resposta é a mesma exista ou não a conta (D-08). Só o limite por aparelho aparece; o limite de
 * envio de e-mail só acontece para conta que existe, então dizer isso entregaria quem tem conta.
 */
export const resetCode = (code: string | undefined): string => (code === 'over_request_rate_limit' ? 'erro=limite' : 'ok=enviado');

export const newPasswordCode = (code: string | undefined): string =>
  code === 'weak_password' ? 'senha' : code === 'same_password' ? 'igual' : 'trocar';
