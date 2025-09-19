import { useState } from 'react';
import { Box, Grid, GridItem, Textarea, Button, VStack, Heading, Text, Spinner, useToast, HStack } from '@chakra-ui/react';
import axios from 'axios';
import CurriculumViewer from './CurriculumViewer';
import GenerateCurriculumForm from './GenerateCurriculumForm';
import { MemoryManager } from './MemoryManager';
import { ConversationSidebar } from './ConversationSidebar'; // Import the conversation history sidebar

// --- Define the data structures for our application ---

interface MainLayoutProps {
  userId: string;
  onLogout: () => void;
}

interface ChatMessage {
    sender: 'user' | 'ai';
    text: string;
}

// This is the primary data object for a single learning session
interface Conversation {
  id: string;
  userId: string;
  title: string;
  curriculum: any;
  chatHistory: ChatMessage[];
}

const API_URL = 'http://localhost:8000';

// A simple client-side UUID generator
function uuidv4() {
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (c as any ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> (c as any) / 4).toString(16)
  );
}

const MainLayout = ({ userId, onLogout }: MainLayoutProps) => {
  // --- STATE MANAGEMENT ---
  // The single source of truth for the currently active session
  const [currentConversation, setCurrentConversation] = useState<Conversation | null>(null);

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const toast = useToast();
  const [chatInput, setChatInput] = useState('');
  const [lastEditSummary, setLastEditSummary] = useState("");
  const [sidebarKey, setSidebarKey] = useState(Date.now()); // Used to force sidebar refresh

  // --- API HELPER FUNCTIONS ---

  const saveConversation = async (convo: Conversation) => {
    try {
      await axios.post(`${API_URL}/conversations`, convo);
      setSidebarKey(Date.now()); // Trigger sidebar refresh after saving
    } catch (error) {
      console.error("Failed to save conversation state", error);
      toast({ title: "Sync Error", description: "Could not save conversation state.", status: "warning" });
    }
  };

  const handleGenerate = async (topic: string, details: string) => {
    setIsLoading(true);
    try {
      const response = await axios.post(`${API_URL}/generate_curriculum`, { user_id: userId, topic, details });

      const newConversation: Conversation = {
        id: uuidv4(),
        userId: userId,
        title: response.data.title || topic,
        curriculum: response.data,
        chatHistory: [{ sender: 'ai', text: `Here is your initial curriculum for "${topic}".` }]
      };

      setCurrentConversation(newConversation);
      await saveConversation(newConversation); // Save the new conversation to the DB
      toast({ title: "Curriculum generated!", status: "success" });
    } catch (error) {
      console.error("Error generating curriculum:", error);
      toast({ title: "Failed to generate curriculum.", status: "error", isClosable: true });
    } finally {
      setIsLoading(false);
    }
  };

  const handleChatSubmit = async () => {
    if (!chatInput.trim() || !currentConversation) return;

    const userMessage: ChatMessage = { sender: 'user', text: chatInput };
    const updatedHistory = [...currentConversation.chatHistory, userMessage];

    // Optimistically update UI
    setCurrentConversation({ ...currentConversation, chatHistory: updatedHistory });
    setChatInput('');
    setIsLoading(true);

    try {
      const response = await axios.post(`${API_URL}/chat`, {
        user_id: userId,
        topic: currentConversation.title,
        chat_message: userMessage.text,
        current_curriculum: currentConversation.curriculum,
      });

      const updatedConversation: Conversation = {
        ...currentConversation,
        curriculum: response.data,
        chatHistory: [...updatedHistory, { sender: 'ai', text: "I've updated the curriculum based on your request." }]
      };

      setCurrentConversation(updatedConversation);
      await saveConversation(updatedConversation); // Save the updated state
    } catch (error) {
      console.error('Error during chat interaction:', error);
      setCurrentConversation({ ...currentConversation, chatHistory: [...updatedHistory, { sender: 'ai', text: "Sorry, I had an error." }]});
      toast({ title: "Failed to update via chat.", status: "error" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectConversation = async (conversationId: string) => {
    setIsLoading(true);
    try {
      const response = await axios.get(`${API_URL}/conversations/${userId}/${conversationId}`);
      setCurrentConversation(response.data);
    } catch (error) {
      toast({ title: "Failed to load curriculum.", status: "error" });
      setCurrentConversation(null); // Clear the view if loading fails
    } finally {
      setIsLoading(false);
    }
  };

  const handleCurriculumChange = (newCurriculum: any, summary: string) => {
    if (!currentConversation) return;
    const updatedConversation = { ...currentConversation, curriculum: newCurriculum };
    setCurrentConversation(updatedConversation);
    setLastEditSummary(summary);
  };

  const handleManualSave = async () => {
    if (!currentConversation) return;
    setIsLoading(true);
    try {
      // First, save the latest state of the conversation (including curriculum changes)
      await saveConversation(currentConversation);

      // Then, update the long-term memory with the specific edit summary
      await axios.post(`${API_URL}/save_manual_edit`, {
        user_id: userId,
        curriculum: currentConversation.curriculum, // Not used by endpoint, but good practice
        edit_summary: lastEditSummary || "User manually updated the curriculum"
      });
      toast({ title: "Changes saved!", description: "Curriculum and your preferences have been saved.", status: "success" });
    } catch (error) {
      console.error('Error saving manual changes:', error);
      toast({ title: "Save failed.", status: "error" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Grid templateColumns="250px 1fr" gap={6} height="calc(100vh - 120px)">
      {/* --- SIDEBAR --- */}
      <GridItem>
        <ConversationSidebar
          key={sidebarKey} // This key forces a re-render when a conversation is saved
          userId={userId}
          onSelectConversation={handleSelectConversation}
          onNewConversation={() => setCurrentConversation(null)}
        />
      </GridItem>

      {/* --- MAIN CONTENT AREA --- */}
      <GridItem>
        {isLoading && <Box textAlign="center" p={10}><Spinner size="xl" /></Box>}

        {!isLoading && (
          currentConversation ? (
            <Grid templateColumns="2fr 1fr" gap={6} height="100%">
              <VStack align="stretch" spacing={4}>
                <CurriculumViewer curriculum={currentConversation.curriculum} onCurriculumChange={handleCurriculumChange} />
                <Button onClick={handleManualSave} colorScheme="green" mt={4} isLoading={isLoading}>Save Changes & Update Memory</Button>
              </VStack>
              <VStack align="stretch" spacing={4}>
                <Heading size="lg">Chat with AI</Heading>
                <VStack height="100%" overflowY="auto" p={3} borderWidth="1px" borderRadius="md" align="stretch" spacing={4}>
                  {currentConversation.chatHistory.map((msg, index) => (
                    <Box key={index} bg={msg.sender === 'user' ? 'blue.100' : 'gray.100'} p={3} borderRadius="md" alignSelf={msg.sender === 'user' ? 'flex-end' : 'flex-start'} maxW="80%">
                      <Text>{msg.text}</Text>
                    </Box>
                  ))}
                </VStack>
                <Textarea placeholder="Type here to modify..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyPress={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSubmit(); } }} />
                <Button onClick={handleChatSubmit} colorScheme="teal" isLoading={isLoading}>Send (Enter)</Button>
                <HStack>
                  <Button onClick={onLogout} variant="outline" flex="1">Logout</Button>
                  <MemoryManager userId={userId} />
                </HStack>
              </VStack>
            </Grid>
          ) : (
            <GenerateCurriculumForm onGenerate={handleGenerate} isLoading={isLoading} />
          )
        )}
      </GridItem>
    </Grid>
  );
};

export default MainLayout;
