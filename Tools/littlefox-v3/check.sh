export NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
export BROWSER_CHANNEL=msedge
for n in "$@";do node Tools/littlefox-v3/check.cjs "$PWD/Tools/littlefox-v3/$n-v3.zip" >Tools/littlefox-v3/$n.check 2>&1;head -c800 Tools/littlefox-v3/$n.check;done
