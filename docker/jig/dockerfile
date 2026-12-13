FROM node:26.15

# npm follows the Node line it ships with (npm 11 for Node 26), so its notices about newer majors are only noise
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

RUN apt-get update \
	&& apt-get upgrade -y \
	&& apt-get install -y bc ed nano fonts-powerline pciutils \
	&& apt-get clean \
	&& rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

# system-wide (/etc/bash.bashrc, /etc/synth-shell), since the container runs as the host user, whatever its id
WORKDIR /root
RUN git clone --recursive https://github.com/andresgongora/synth-shell.git \
	&& chmod +x synth-shell/setup.sh \
	&& yes | synth-shell/setup.sh install

WORKDIR /project
