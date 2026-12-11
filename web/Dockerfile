FROM node:22-slim
# Not /app: Next.js confuses the app/app route (shipper portal) with the root layout when the project itself lives at /app, and ships pages with no styles.
WORKDIR /srv/web
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
CMD ["npm", "start"]
