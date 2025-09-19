import { ChakraProvider, Box, Heading, Container } from '@chakra-ui/react';
import { useState } from 'react';
import LoginScreen from './components/LoginScreen';
import MainLayout from './components/MainLayout';

function App() {
  const [userId, setUserId] = useState<string | null>(localStorage.getItem('userId'));

  const handleLogin = (id: string) => {
    localStorage.setItem('userId', id);
    setUserId(id);
  };

  const handleLogout = () => {
    localStorage.removeItem('userId');
    setUserId(null);
  };

  return (
    <ChakraProvider>
      <Container maxW="container.2xl" p={4}>
        <Heading mb={4} textAlign="center">AI Curriculum Designer</Heading>
        {userId ? (
            <MainLayout userId={userId} onLogout={handleLogout} />
        ) : (
            <LoginScreen onLogin={handleLogin} />
        )}
      </Container>
    </ChakraProvider>
  );
}

export default App;
