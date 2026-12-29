# `blood test` on x86-64

The compiler is built for x86-64-v3 and does not start under Rosetta, so on
Apple silicon `blood check` and `blood test` for x64 need an emulated machine.
These are the steps by hand. They take hours: a cold `blood check` 6 to 7
minutes, one small test file 15 to 40 seconds, `app/host` 30 to 60 minutes, all
tests 2.4 to 5.3 hours. Name single files where that is enough.

1. **The system of the guest.** Make a container of the image `chord-blood:x64`
   with `docker create --platform linux/amd64 --network none`, `docker export`
   it to `root.tar`, and remove that one container by its id.
2. **The host of qemu.** Start a container of `chord-blood:arm64` under a name
   of its own, with `--init --cpus 6 --memory 10g`, no mounts, `sleep infinity`.
   In it, as root:
   - `dpkg --add-architecture amd64 && apt-get update`
   - `apt-get install -y --no-install-recommends qemu-system-x86 seabios e2fsprogs cpio kmod zstd`
   - `apt-get download busybox-static:amd64` and the kernel, whose name is what
     `apt-cache depends linux-image-cloud-amd64:amd64` says.
   - Copy the source in and run `blood pkg fetch` as `dev`.
   - Disconnect the container from its network. It needs none from here on.
3. **The first disk, in memory.** `dpkg-deb -x` the kernel into `/kernel` and
   busybox into `/mini`. In `/mini` make `dev proc sys root bin`, copy busybox
   to `bin/`, and unpack the kernel's `virtio_blk.ko.xz` to `v.ko`. Its `init`,
   an executable script of `#!/bin/busybox sh` in which each command is one of
   busybox: mount devtmpfs, proc and sysfs; `insmod /v.ko`; mount `/dev/vda` as
   ext4 on `/root`; move the three mounts below `/root`;
   `exec busybox switch_root /root /qa`. Then, in `/mini`:
   `find . | cpio -o -H newc > /initrd`.
4. **The disk.** Unpack `root.tar` to `/guest`, copy `blood` and `.cache` of
   `/home/dev` into its `/home/dev` with their owners, and busybox to
   `/guest/busybox`. `/guest/qa`, executable, is a bash script and the first
   process: it sets `PATH=/usr/local/bin:/usr/bin:/bin`, mounts devpts on
   `/dev/pts` and tmpfs on `/dev/shm`, brings `lo` up, runs
   `su -s /bin/bash dev -c 'cd ~/chord; export BLOOD_NO_UPDATE_CHECK=1 DENO_NO_UPDATE_CHECK=1; blood check && blood test FILE'`,
   prints how that ended, and runs `sync; /busybox poweroff -f`.
   Then `truncate -s 14G /disk; mke2fs -q -t ext4 -F -d /guest /disk`.
5. **The run**, with VERSION for the kernel's:

   ```sh
   nice -n 19 timeout 7200 qemu-system-x86_64 -accel tcg -cpu max -smp 6 \
     -m 8192 -nic none -display none -serial stdio -no-reboot \
     -kernel /kernel/boot/vmlinuz-VERSION -initrd /initrd \
     -append 'console=ttyS0 quiet panic=1' \
     -drive file=/disk,format=raw,if=virtio
   ```

   What counts is the result that `qa` printed. qemu ends with 0 also where a
   test failed.
