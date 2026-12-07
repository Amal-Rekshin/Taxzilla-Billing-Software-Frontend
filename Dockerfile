# syntax=docker/dockerfile:1

# Stage 1: Build Frontend Assets
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_API_BASE_URL=""
ARG VITE_SHARED_REPORTS_API_BASE_URL=""
ARG VITE_APP_TITLE="Taxzilla Billing"
ARG VITE_RAZORPAY_CHECKOUT_URL="https://checkout.razorpay.com/v1/checkout.js"
ARG VITE_EINVOICE_ENABLED="false"

ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_SHARED_REPORTS_API_BASE_URL=${VITE_SHARED_REPORTS_API_BASE_URL}
ENV VITE_APP_TITLE=${VITE_APP_TITLE}
ENV VITE_RAZORPAY_CHECKOUT_URL=${VITE_RAZORPAY_CHECKOUT_URL}
ENV VITE_EINVOICE_ENABLED=${VITE_EINVOICE_ENABLED}

RUN npm run build

# Stage 2: Hardened Nginx Runtime
FROM nginx:1.27-alpine

# Copy built distribution files
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy customized Nginx server block
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Set unprivileged permissions
RUN touch /var/run/nginx.pid && \
    chown -R nginx:nginx /var/run/nginx.pid /var/cache/nginx /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

