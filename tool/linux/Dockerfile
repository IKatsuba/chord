# The machine that chord's Linux build is made and tested on. tool/linux/box.ts builds and runs it.
# Blood is also where its own installer would put it: the check of NOTICES reads the toolchain's licences there.
# Trixie: Blood asks for clang 16 or later, and bookworm has 14. The two packages for amd64 are what an x64 build is linked with on arm64.
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates clang curl expect file gcc-x86-64-linux-gnu git libc6-dev-amd64-cross lld locales-all lsof make openssl procps rsync strace tmux unzip xz-utils \
  && rm -rf /var/lib/apt/lists/*
ARG TARGETARCH
ARG BLOOD=0.0.25
ARG DENO=2.9.7
RUN set -eu; cd /tmp; \
  case "$TARGETARCH" in \
    arm64) blood=linux-arm64 blood_sum=68a0dd09f4386ee8a39c4120857e015fc94afa1830ca98341bb7a0fb294b2249 \
      deno=aarch64 deno_sum=c832298b1ad4422481334855f6003e0f54145762c5a134f20a489511d2f65bbf ;; \
    amd64) blood=linux-x86_64 blood_sum=0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84 \
      deno=x86_64 deno_sum=c6527f24f4b16031d3ae4fa9f658d5f11534c8d84ce7dc8502420280919c3490 ;; \
  esac; \
  curl -fsSL "https://github.com/anomalyco/blood/releases/download/v$BLOOD/blood-$BLOOD-$blood.tar.gz" -o blood.tgz; \
  curl -fsSL "https://github.com/denoland/deno/releases/download/v$DENO/deno-$deno-unknown-linux-gnu.zip" -o deno.zip; \
  echo "$blood_sum  blood.tgz" | sha256sum -c; echo "$deno_sum  deno.zip" | sha256sum -c; \
  mkdir /opt/blood; tar -xzf blood.tgz -C /opt/blood; unzip -q deno.zip -d /usr/local/bin; rm blood.tgz deno.zip; \
  ln -s /opt/blood/blood /usr/local/bin/blood; \
  useradd -m -s /bin/bash dev; \
  install -d -o dev -g dev /home/dev/.blood /home/dev/.blood/toolchains; ln -s /opt/blood "/home/dev/.blood/toolchains/v$BLOOD"
ENV LANG=C.UTF-8 DENO_NO_UPDATE_CHECK=1 BLOOD_NO_UPDATE_CHECK=1
USER dev
WORKDIR /home/dev/chord
