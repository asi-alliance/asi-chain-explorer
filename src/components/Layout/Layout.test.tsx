import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Layout from './Layout';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});
jest.mock('../AdvancedSearch', () => () => null);

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Layout>
        <div />
      </Layout>
    </MemoryRouter>,
  );
  return within(screen.getByRole('navigation', { name: 'Primary' })).getAllByRole('link');
}

test('keeps the header tabs to Blocks and Validators', () => {
  const names = renderAt('/').map((tab) => tab.textContent);
  expect(names).toEqual(['Blocks', 'Validators']);
});

test.each(['/transactions', '/pending', '/statistics'])('marks Blocks active on %s', (path) => {
  expect(
    renderAt(path)
      .filter((tab) => tab.getAttribute('aria-current') === 'page')
      .map((tab) => tab.textContent),
  ).toEqual(['Blocks']);
});

test('marks only the Validators tab active on the validators page', () => {
  const view = renderAt('/validators');
  expect(
    view.filter((tab) => tab.getAttribute('aria-current') === 'page').map((tab) => tab.textContent),
  ).toEqual(['Validators']);
});

test('opens the search palette with Ctrl+K and closes it with Escape', () => {
  renderAt('/');
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  expect(screen.getByRole('dialog', { name: 'Search the chain' })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Search the chain' })).not.toBeInTheDocument();
});
