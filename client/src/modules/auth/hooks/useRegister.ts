import { useState } from "react";
import { authService } from "../api";
import { useNavigate } from "react-router-dom";
import type { userData } from "../types";
import { useAuth } from "../context/AuthContext";
import { useReturnTo } from "./useReturnTo";

type RegisterRequest = (data: userData) => ReturnType<typeof authService.registerIndividual>;

function useRegistration(request: RegisterRequest) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const returnTo = useReturnTo();
  const { login: saveAuth } = useAuth();

  const register = async (data: userData) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await request(data);
      saveAuth({
        user: result.data.user,
        organization: result.data.organization,
        accessToken: result.data.accessToken,
      });
      navigate(returnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't create your account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return { register, isLoading, error };
}

export const useIndividualRegister = () => useRegistration(authService.registerIndividual);
export const useCreateOrg = () => useRegistration(authService.createOrg);
export const useJoinOrg = () => useRegistration(authService.joinOrg);
