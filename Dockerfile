FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV VITE_DEMO_LIMITED=true
RUN npm run build

FROM nginx:1.28-alpine
RUN apk add --no-cache apache2-utils ca-certificates gettext
COPY --from=build /app/dist /usr/share/nginx/html
COPY render-nginx.conf.template /etc/nginx/render-nginx.conf.template
COPY render-entrypoint.sh /usr/local/bin/render-entrypoint
RUN chmod +x /usr/local/bin/render-entrypoint
EXPOSE 10000
ENTRYPOINT ["/usr/local/bin/render-entrypoint"]
