# Use Node.js version 22, the current LTS version, which fixes the Vite crypto issue.
FROM node:22

# Set the working directory in the container
WORKDIR /app

# Copy package.json and package-lock.json to leverage Docker cache
COPY package*.json ./

# Install project dependencies
RUN npm install

# Copy the rest of the application's source code
COPY . .

# Vite's dev server needs to be exposed on all network interfaces inside the container
ENV VITE_SERVER_HOST=true

# Make port 3000 available to the world outside this container
EXPOSE 3000

# Run the app in development mode
CMD ["npm", "run", "dev"]
