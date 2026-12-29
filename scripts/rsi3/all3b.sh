#!/bin/sh
for s in $(seq 101 120); do for a in H R F S; do echo "$a $s"; done; done | xargs -P2 -n2 sh -c 'node run3b.mjs $0 $1'
echo done > results3b/DONE
