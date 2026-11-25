import axios from 'axios';

const aiClient = axios.create({
  baseURL: import.meta.env.VITE_AI_API_URL || 'http://localhost:8000/api/ai',
  timeout: 30000,
});

export const aiApi = {
  searchCakes: ({ file, name = '', flavor = '', color = '', size = '' }) => {
    const formData = new FormData();
    if (file) formData.append('file', file);
    if (name) formData.append('name', name);
    if (flavor) formData.append('flavor', flavor);
    if (color) formData.append('color', color);
    if (size) formData.append('size', size);

    return aiClient.post('/search', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  chat: (message) => aiClient.post('/chat', { message }),
};