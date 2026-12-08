# Build stage
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Empty value hides the Phoenix link (e.g. when only the app is published).
ARG VITE_PHOENIX_URL=http://localhost:6006
ENV VITE_PHOENIX_URL=$VITE_PHOENIX_URL
RUN npm run build

# Production stage
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
