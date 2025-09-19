import { useState } from 'react';
import { Box, Input, Button, VStack, Heading, FormControl, FormLabel, Textarea, useToast } from '@chakra-ui/react';
import axios from 'axios';

const API_URL = 'http://localhost:8000';

interface LoginScreenProps {
  onLogin: (userId: string) => void;
}

const LoginScreen = ({ onLogin }: LoginScreenProps) => {
  const [view, setView] = useState<'initial' | 'onboarding'>('initial');
  const [isLoading, setIsLoading] = useState(false);
  const toast = useToast();

  // State for all form fields
  const [userId, setUserId] = useState('');
  const [company, setCompany] = useState('');
  const [background, setBackground] = useState('');
  const [skills, setSkills] = useState('');
  const [weaknesses, setWeaknesses] = useState('');
  const [learningStyle, setLearningStyle] = useState('');

  const handleCheckUser = async () => {
    if (!userId.trim()) return;
    setIsLoading(true);
    try {
      // Check if user exists
      await axios.get(`${API_URL}/user/${userId.trim()}`);
      // If successful (no 404 error), log them in
      toast({ title: `Welcome back, ${userId}!`, status: "success", duration: 2000 });
      onLogin(userId.trim());
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        // User not found, switch to onboarding view
        toast({ title: "New user detected!", description: "Please tell us a bit about yourself.", status: "info" });
        setView('onboarding');
      } else {
        console.error("Login error:", error);
        toast({ title: "Login failed", description: "Could not connect to the server.", status: "error" });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const payload = {
        user_id: userId,
        company,
        background,
        skills: skills.split(',').map(s => s.trim()), // Simple comma-separated parsing
        weaknesses: weaknesses.split(',').map(w => w.trim()),
        learning_style: learningStyle
      };
      await axios.post(`${API_URL}/onboard_user`, payload);
      toast({ title: "Onboarding successful!", description: "Let's start learning.", status: "success" });
      onLogin(userId);
    } catch (error) {
      console.error("Onboarding error:", error);
      toast({ title: "Onboarding failed", status: "error" });
    } finally {
      setIsLoading(false);
    }
  };

  if (view === 'onboarding') {
    return (
      <Box maxW="md" mx="auto" mt={10} as="form" onSubmit={handleOnboardSubmit}>
        <VStack spacing={4}>
          <Heading size="lg">Welcome, {userId}!</Heading>
          <FormControl isRequired><FormLabel>Company</FormLabel><Input value={company} onChange={e => setCompany(e.target.value)} /></FormControl>
          <FormControl isRequired><FormLabel>Your Background</FormLabel><Textarea placeholder="e.g., Software Engineer with 5 years of Python experience." value={background} onChange={e => setBackground(e.target.value)} /></FormControl>
          <FormControl isRequired><FormLabel>Your Skills (comma-separated)</FormLabel><Input placeholder="e.g., Python, SQL, React" value={skills} onChange={e => setSkills(e.target.value)} /></FormControl>
          <FormControl isRequired><FormLabel>Your Weaknesses (comma-separated)</FormLabel><Input placeholder="e.g., Networking, Frontend CSS" value={weaknesses} onChange={e => setWeaknesses(e.target.value)} /></FormControl>
          <FormControl isRequired><FormLabel>Preferred Learning Style</FormLabel><Input placeholder="e.g., Hands-on projects, video tutorials" value={learningStyle} onChange={e => setLearningStyle(e.target.value)} /></FormControl>
          <Button type="submit" colorScheme="teal" isLoading={isLoading} width="full">Complete Onboarding</Button>
        </VStack>
      </Box>
    );
  }

  return (
    <Box maxW="sm" mx="auto" mt={20}>
      <VStack spacing={4}>
        <Heading size="md">Enter Your User ID</Heading>
        <Input
          placeholder="e.g., demo-user-007"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleCheckUser()}
        />
        <Button colorScheme="teal" onClick={handleCheckUser} isLoading={isLoading}>
          Continue
        </Button>
      </VStack>
    </Box>
  );
};

export default LoginScreen;
