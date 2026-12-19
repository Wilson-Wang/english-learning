export NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
export BROWSER_CHANNEL=msedge
for n in "$@";do node Tools/junior/check.cjs "$PWD/Tools/junior/$n-v3.zip" >Tools/junior/$n.check 2>&1;head -c800 Tools/junior/$n.check;done
