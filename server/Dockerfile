# 云托管服务 · 最小镜像
# 构建：docker build -t tidy-server ./server
# 部署：wxcloud run:deploy --envId <envId> --serviceName tidy-api --containerPort 80 --dockerfile Dockerfile --targetDir .
FROM node:20-alpine

WORKDIR /app
COPY index.js package.json ./

ENV PORT=80
EXPOSE 80

CMD ["node", "index.js"]
