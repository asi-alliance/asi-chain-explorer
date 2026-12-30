import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Breadcrumb from './Breadcrumb';
import { FromNavProvider } from '../FromNav';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});

function renderCrumb(path: string, ui: React.ReactElement) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <FromNavProvider>{ui}</FromNavProvider>
    </MemoryRouter>,
  );
}

test('returns to the originating screen named in from', () => {
  renderCrumb('/height/42?from=%2Fvalidators', <Breadcrumb items={[{ label: '#42' }]} />);

  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Validators' })).toHaveAttribute('href', '/validators');
  expect(screen.getByText('#42')).toBeInTheDocument();
});

test('falls back to Blocks when the page was opened without from', () => {
  renderCrumb('/transaction/abc', <Breadcrumb items={[{ label: 'abc' }]} />);

  expect(screen.getByRole('link', { name: 'Blocks' })).toHaveAttribute('href', '/');
});

test('keeps the current page as from on a trail link', () => {
  renderCrumb(
    '/block/hash/abcd?from=%2F',
    <Breadcrumb items={[{ label: '#9', to: '/height/9' }, { label: 'abcd' }]} />,
  );

  expect(screen.getByRole('link', { name: 'Blocks' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: '#9' })).toHaveAttribute(
    'href',
    '/height/9?from=%2Fblock%2Fhash%2Fabcd%3Ffrom%3D%252F',
  );
});
