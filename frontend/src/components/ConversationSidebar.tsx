import { VStack, Button, Text, Spinner, Box } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import axios from 'axios';

const API_URL = 'http://localhost:8000';

interface ConversationMeta {
  id: string;
  title: string;
}

interface ConversationSidebarProps {
  userId: string;
  onSelectConversation: (conversationId: string) => void;
  onNewConversation: () => void;
}

export const ConversationSidebar = ({ userId, onSelectConversation, onNewConversation }: ConversationSidebarProps) => {
  const [conversations, setConversations] = useState<ConversationMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchConversations = async () => {
      setIsLoading(true);
      try {
        const response = await axios.get(`${API_URL}/conversations/${userId}`);
        setConversations(response.data);
      } catch (error) {
        console.error("Failed to fetch conversations", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchConversations();
  }, [userId]);

  return (
    <VStack align="stretch" spacing={2} p={2} bg="gray.50" borderRadius="md" height="100%">
      <Button onClick={onNewConversation} colorScheme="blue" mb={4}>
        + New Curriculum
      </Button>
      <Text fontWeight="bold" fontSize="sm" color="gray.500" px={2}>History</Text>
      {isLoading ? <Spinner /> : (
        <VStack align="stretch" spacing={1}>
          {conversations.map(convo => (
            <Button
              key={convo.id}
              onClick={() => onSelectConversation(convo.id)}
              variant="ghost"
              justifyContent="flex-start"
              textAlign="left"
              isTruncated
            >
              {convo.title}
            </Button>
          ))}
        </VStack>
      )}
    </VStack>
  );
};
