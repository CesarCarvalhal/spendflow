# Built from the root of the repository: docker build -f apps/api/Dockerfile .
FROM node:26-alpine AS build
WORKDIR /repo
RUN npm install --global pnpm@12.31.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @spendflow/api...
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm build:shared \
  && pnpm --filter @spendflow/api exec prisma generate \
  && pnpm --filter @spendflow/api build \
  && pnpm --filter @spendflow/api deploy --prod /app

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
RUN mkdir uploads && chown node:node uploads
ENV UPLOADS_DIR=/app/uploads
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
