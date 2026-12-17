import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {devApi} from './server/dev-api';

// devApi chỉ chạy khi `npm run dev`: nó gọi các hàm trong /api giống Vercel.
export default defineConfig({
  plugins: [react(), devApi()],
});
