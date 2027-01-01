---
title: "Docker 개념 정리: 컨테이너부터 Dockerfile까지"
date: "2026-04-19"
summary: "VM과 컨테이너의 차이, 이미지·컨테이너·레지스트리 구조, Dockerfile 작성 방법까지 Docker 핵심 개념을 정리했다."
category: "DevOps · Infra"
tags:
  - Docker
  - Container
  - DevOps
featured: false
---

# Docker 개념 정리: 컨테이너부터 Dockerfile까지

## 왜 Docker인가

애플리케이션을 배포하다 보면 "내 로컬에선 잘 되는데 서버에서 안 된다"는 상황을 자주 겪는다. 원인은 대부분 **환경 차이**다. Node.js 버전이나 OS, 설치된 패키지가 서로 다르기 때문이다. Docker는 이 문제를 **컨테이너**라는 단위로 해결한다. 애플리케이션과 실행 환경을 함께 묶어 어디서든 동일하게 동작하도록 보장한다.

---

## VM vs 컨테이너

VM과 컨테이너는 **커널**을 따로 가지는지, 함께 쓰는지가 다르다. 커널은 CPU, 메모리, 디스크를 직접 관리하는 OS의 핵심 부분이다. 커널이 낯설다면 [커널이란 무엇인가](/posts/what-is-kernel)를 먼저 읽는 것이 좋다.

```diagram
docker-concepts
```

| | VM | 컨테이너 |
|---|---|---|
| 가상화 단위 | 컴퓨터 한 대 (OS 포함) | 프로세스 (OS 커널 공유) |
| 기동 시간 | 수십 초 | 1초 미만 |
| 이미지 크기 | 수천 MB | 수십~수백 MB |
| 격리 수준 | 강함 (OS 커널까지 분리) | 상대적으로 약함 (OS 커널 공유) |

하이퍼바이저는 컴퓨터 한 대의 자원을 나눠 여러 VM을 실행하는 프로그램이고, Guest OS는 그 VM 안에 설치한 OS다. VM은 하이퍼바이저 위에 Guest OS 전체를 올리기 때문에 무겁다. 컨테이너는 Host OS의 커널을 공유하고 **프로세스 격리**만 수행하므로 훨씬 가볍다. Docker는 Linux의 `namespace`(격리)와 `cgroup`(자원 제한)을 활용해 이를 구현한다.

컨테이너의 격리는 VM보다 약하지만, 일반적인 서비스를 운영하기에는 대체로 충분하다. 신뢰할 수 없는 코드를 실행해야 한다면 VM 수준의 격리를 고려한다.

---

## 핵심 개념 3가지

### 1. 이미지 (Image)

컨테이너를 만들기 위한 **읽기 전용 템플릿**이다. 여러 레이어를 쌓은 구조라서, 다시 빌드할 때 바뀌지 않은 레이어는 캐시를 재사용한다. 다만 한 레이어가 바뀌면 그 위에 쌓인 레이어도 모두 다시 빌드한다. 그래서 자주 바뀌는 소스 코드는 의존성보다 나중에 복사한다.

```
COPY . /app           ← app layer
RUN npm ci            ← deps layer
node:20-alpine        ← runtime layer
alpine                ← base layer
```

### 2. 컨테이너 (Container)

이미지를 **실행한 인스턴스**다. 이미지 위에 쓰기 가능한 레이어가 추가된다. 컨테이너를 삭제하면 해당 레이어도 사라진다.

```bash
docker run -d -p 3000:3000 --name my-app my-image:latest
```

### 3. 레지스트리 (Registry)

이미지를 저장하고 공유하는 저장소다. 공개 레지스트리로는 **Docker Hub**가 있고, 사내에서는 ECR(AWS), GCR(GCP), Harbor 등을 사용한다.

```bash
docker pull node:20-alpine          # 이미지 받기
docker push my-registry/my-app:1.0  # 이미지 올리기
```

---

## Dockerfile 작성

Dockerfile은 이미지를 만드는 **레시피**다.

```dockerfile
# 1. 베이스 이미지 선택
FROM node:20-alpine AS base

# 2. 작업 디렉토리 설정
WORKDIR /app

# 3. 의존성 설치 (캐시 활용을 위해 package.json 먼저 복사)
COPY package.json package-lock.json ./
RUN npm ci

# 4. 소스 복사
COPY . .

# 5. 빌드
RUN npm run build

# 6. 포트 노출
EXPOSE 3000

# 7. 실행 명령
CMD ["node", "server.js"]
```

### 멀티 스테이지 빌드

빌드 결과물만 최종 이미지에 포함시켜 크기를 줄이는 패턴이다. 아래 예시는 Next.js 기준이며, `next.config.js`에 `output: "standalone"`을 설정해야 `.next/standalone` 폴더가 생성된다.

```dockerfile
# --- Build stage ---
FROM node:20-alpine AS builder
WORKDIR /app
COPY . .
RUN npm ci && npm run build

# --- Production stage ---
FROM node:20-alpine AS runner
WORKDIR /app
# 빌드 결과물만 복사
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000
CMD ["node", "server.js"]
```

TypeScript 컴파일러 같은 개발용 의존성과 소스 코드가 최종 이미지에 포함되지 않아 이미지 크기가 크게 줄어든다.

---

## 자주 쓰는 명령어

```bash
# 이미지 관련
docker build -t my-app:latest .     # Dockerfile로 이미지 빌드
docker images                        # 이미지 목록
docker rmi my-app:latest             # 이미지 삭제

# 컨테이너 관련
docker run -d -p 3000:3000 my-app    # 백그라운드 실행
docker ps                            # 실행 중인 컨테이너 목록
docker ps -a                         # 전체 컨테이너 목록
docker stop my-app                   # 컨테이너 중지
docker rm my-app                     # 컨테이너 삭제
docker logs -f my-app                # 로그 스트리밍
docker exec -it my-app sh            # 컨테이너 내부 접속

# 볼륨 / 네트워크
docker volume create my-vol
docker run -v my-vol:/data my-app
```

---

## docker-compose

여러 컨테이너를 함께 관리할 때 사용한다. 예시: Next.js 앱 + PostgreSQL.

```yaml
# docker-compose.yml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgres://user:pass@db:5432/mydb
    depends_on:
      - db

  db:
    image: postgres:16-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
      POSTGRES_DB: mydb

volumes:
  postgres_data:
```

```bash
docker compose up -d    # 모든 서비스 시작
docker compose down     # 모든 서비스 중지 및 삭제
docker compose logs -f  # 로그 확인
```

---

## 정리

Docker를 쓰면 "환경 차이" 문제를 근본적으로 해결할 수 있다. 먼저 이미지, 컨테이너, 레지스트리의 흐름을 이해하는 것이 좋다. 여기에 Dockerfile 레이어 캐시 전략(의존성 먼저 복사)과 멀티 스테이지 빌드를 잘 활용하면, 빌드 속도를 높이고 이미지 크기도 줄일 수 있다.
