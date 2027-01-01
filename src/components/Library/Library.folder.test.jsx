import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';

import Library from './index';
import { createFavoriteFolder, updateFavoriteFolder } from '../../service/Favorites';

jest.mock('../Auth/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, loading: false }) }));
jest.mock('../../utils/bookmarks', () => ({ fetchBookmarks: async () => [] }));
jest.mock('../../utils/conversationBookmarks', () => ({ fetchConversationBookmarks: async () => [] }));
jest.mock('../../utils/graphBookmarks', () => ({ fetchGraphBookmarks: async () => [] }));
jest.mock('../../service/Favorites', () => ({
    listFavoriteFolders: async () => ({ folders: [{ fid: 1, name: 'Existing' }] }),
    createFavoriteFolder: jest.fn(),
    updateFavoriteFolder: jest.fn(),
}));

beforeAll(() => {
    window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
});

it.each(['create', 'rename'])('rejects whitespace before a folder %s and trims a valid name', async (action) => {
    render(<MemoryRouter initialEntries={['/library']}><Library /></MemoryRouter>);
    const menu = await screen.findByRole('button', { name: 'Open Existing menu' });
    if (action === 'create') {
        fireEvent.click(screen.getByRole('button', { name: 'Add folder' }));
    } else {
        fireEvent.click(menu);
        fireEvent.click(await screen.findByText('Rename'));
    }
    const dialog = within(await screen.findByRole('dialog'));
    const input = dialog.getByLabelText('Folder name');
    const save = dialog.getByRole('button', { name: 'Save' });
    fireEvent.change(input, { target: { value: '  \u3000 ' } });
    expect(save).toBeDisabled();
    expect(createFavoriteFolder).not.toHaveBeenCalled();
    expect(updateFavoriteFolder).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '  My folder  ' } });
    fireEvent.click(save);
    if (action === 'create') expect(createFavoriteFolder).toHaveBeenCalledWith('My folder');
    else expect(updateFavoriteFolder).toHaveBeenCalledWith(1, 'My folder');
});
