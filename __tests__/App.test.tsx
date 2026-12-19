/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { TextInput } from 'react-native';
import App from '../App';

type Renderer = ReturnType<typeof ReactTestRenderer.create>;

async function renderApp(): Promise<Renderer> {
  let renderer: Renderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  return renderer!;
}

function findButton(renderer: Renderer, label: string) {
  return renderer.root
    .findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith(label),
    )
    .at(0);
}

function hasText(renderer: Renderer, value: string): boolean {
  return (
    renderer.root.findAll(node => node.props?.children === value).length > 0
  );
}

async function press(
  node: NonNullable<ReturnType<Renderer['root']['findAll']>[number]>,
) {
  await ReactTestRenderer.act(async () => {
    node.props.onPress();
  });
}

async function type(renderer: Renderer, value: string) {
  const input = renderer.root.findByType(TextInput);
  await ReactTestRenderer.act(async () => {
    input.props.onChangeText(value);
  });
}

test('affiche la boîte de réception de démo', async () => {
  const renderer = await renderApp();
  expect(hasText(renderer, 'Messages')).toBe(true);
  expect(hasText(renderer, 'Maman')).toBe(true);
  expect(hasText(renderer, 'Léa')).toBe(true);
});

test('ouvre une conversation et envoie un message', async () => {
  const renderer = await renderApp();
  await press(findButton(renderer, 'Maman')!);
  expect(hasText(renderer, "N'oublie pas le pain en rentrant 😊")).toBe(true);

  await type(renderer, 'Bonjour Maman !');
  await press(findButton(renderer, 'Envoyer')!);
  expect(hasText(renderer, 'Bonjour Maman !')).toBe(true);
});

test('recherche dans les messages', async () => {
  const renderer = await renderApp();
  await press(findButton(renderer, 'Rechercher')!);
  await type(renderer, 'ciné');
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(() => resolve(), 300));
  });
  expect(hasText(renderer, 'On se retrouve à 19h au ciné ?')).toBe(true);
});

test('masque les conversations archivées de la boîte de réception', async () => {
  const renderer = await renderApp();
  expect(hasText(renderer, 'Banque')).toBe(false);
  expect(hasText(renderer, 'Maman')).toBe(true);
});
