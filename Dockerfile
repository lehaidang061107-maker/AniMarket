FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY backend ./backend
COPY frontend ./frontend
COPY shared ./shared
COPY database/migrations ./database/migrations
EXPOSE 5173
CMD ["npm", "start"]
