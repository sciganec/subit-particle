#!/bin/sh
for s in $(seq 1 20); do for a in M C E S; do echo "$a $s"; done; done | xargs -P2 -n2 sh -c 'node run.mjs $0 $1'
echo done > results/DONE
